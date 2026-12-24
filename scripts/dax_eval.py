#!/usr/bin/env python3
"""A small DAX expression evaluator for reconstructing upstream HTML measures in QA.

It covers the scalar subset the City Sustainability Scorecard's HTML measures use to assemble
markup: VAR/RETURN, string and number literals, `&`, arithmetic, comparisons, `&&`, `||`,
IF, SWITCH (including SWITCH(TRUE(), …)), NOT, ISBLANK, FORMAT, ABS, DIVIDE, IFERROR, VALUE,
PATHITEM, SUBSTITUTE, MIN/MAX (two arguments), TRUE(), FALSE(), BLANK().

Additive extensions (VF-05 Peaches pages; existing inputs evaluate exactly as before):
`DaxEval(..., scoped=True)` splits the measure into top-level VARs and RETURN by parenthesis depth,
so expression-scoped `VAR ... RETURN ...` blocks (inside IF, CONCATENATEX, ...) evaluate with
their own scope. Also: prefix `NOT x`, exponent literals (`1E6`), FORMAT digit placeholders `#`
and thousands separators (`"0.#"`, `"#,##0"`), UPPER, LOWER, ROUND, INT, TRUNC, MOD, SQRT, PI, COS,
SIN, LEN, LEFT, RIGHT, REPT, and the generated tables GENERATESERIES / FILTER / CONCATENATEX /
COUNTROWS over them (row context `[Value]`). Model tables still have to be supplied by value.

Model-dependent sub-expressions (measure references such as [Avg Livability Score],
SELECTEDVALUE(...), CALCULATE(...), table functions) are NOT evaluated: their exact source text
(whitespace-normalised) or VAR name must be supplied in `values`. Evaluation is lazy, so untaken
IF/SWITCH branches never need values. This keeps the reconstruction independent of the JavaScript
port: the port computes the base measures, the evaluator assembles the author's HTML from them.
"""
from __future__ import annotations

import math
import re

BLANK = None
_TOKEN = re.compile(r"""
    (?P<ws>\s+)|(?P<comment>//[^\n]*|--[^\n]*|/\*.*?\*/)
  | (?P<str>"(?:[^"]|"")*")
  | (?P<num>\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)
  | (?P<measure>\[[^\]]+\])
  | (?P<colref>'[^']+'\[[^\]]+\]|\w+\[[^\]]+\])
  | (?P<tableref>'[^']+')
  | (?P<op>&&|\|\||<=|>=|<>|==|[&+\-*/=<>(),^{}])
  | (?P<name>[A-Za-z_][\w.]*)
""", re.VERBOSE | re.DOTALL)


_COMMENT = re.compile(r"""\"(?:[^\"]|\"\")*\"|'[^'\n]*'|(?P<comment>//[^\n]*|--[^\n]*|/\*.*?\*/)""", re.DOTALL)


def strip_comments(source: str) -> str:
    """The source without its comments; a line that held nothing else goes too. Text in quotes stays as it is:
    HTML in a DAX string may hold a line such as ``--gap:4px`` or ``//``."""
    marked = _COMMENT.sub(lambda m: '\0' if m['comment'] else m[0], source)
    return '\n'.join(line.replace('\0', '') for line in marked.split('\n') if '\0' not in line or line.replace('\0', '').strip())


def norm(text: str) -> str:
    return re.sub(r'\s+', ' ', text).strip()


def tokenize(src: str):
    toks, pos = [], 0
    while pos < len(src):
        m = _TOKEN.match(src, pos)
        if not m:
            raise SyntaxError(f'cannot tokenize at {src[pos:pos + 30]!r}')
        kind = m.lastgroup
        if kind not in ('ws', 'comment'):
            toks.append((kind, m.group(), m.start(), m.end()))
        pos = m.end()
    return toks


class Node:
    __slots__ = ('kind', 'value', 'args', 'src')

    def __init__(self, kind, value=None, args=(), src=''):
        self.kind, self.value, self.args, self.src = kind, value, list(args), src


class Parser:
    # The sign binds looser than ^ and tighter than * (-2^2 is -4).
    PREC = [('||',), ('&&',), ('=', '==', '<>', '<', '>', '<=', '>='), ('&',), ('+', '-'), ('*', '/'), ('^',)]

    def __init__(self, src: str):
        self.src, self.toks, self.i = src, tokenize(src), 0

    def peek(self):
        return self.toks[self.i] if self.i < len(self.toks) else (None, None, len(self.src), len(self.src))

    def take(self, text=None):
        tok = self.peek()
        if text is not None and tok[1] != text:
            raise SyntaxError(f'expected {text!r} got {tok[1]!r} at {self.src[tok[2]:tok[2] + 40]!r}')
        self.i += 1
        return tok

    def parse(self):
        node = self.expr(0)
        if self.i != len(self.toks):
            raise SyntaxError(f'trailing input {self.src[self.peek()[2]:][:60]!r}')
        return node

    def expr(self, level):
        if level == len(self.PREC):
            return self.unary()
        nxt = self.toks[self.i + 1] if self.i + 1 < len(self.toks) else (None, None, 0, 0)
        if level == 2 and self.peek()[0] == 'name' and self.peek()[1].upper() == 'NOT' and nxt[1] != '(':
            # DAX precedence: NOT binds looser than comparisons, tighter than && / || (additive)
            tok = self.take()
            operand = self.expr(2)
            return Node('not', None, [operand], self.src[tok[2]:self.toks[self.i - 1][3]])
        if self.PREC[level] == ('^',) and self.peek()[0] == 'op' and self.peek()[1] in ('-', '+'):
            tok = self.take()
            operand = self.expr(level)
            return Node('neg' if tok[1] == '-' else 'pos', None, [operand], self.src[tok[2]:self.toks[self.i - 1][3]])
        start = self.peek()[2]
        left = self.expr(level + 1)
        while self.peek()[0] == 'op' and self.peek()[1] in self.PREC[level]:
            op = self.take()[1]
            right = self.expr(level + 1)
            left = Node('bin', op, [left, right], self.src[start:self.toks[self.i - 1][3]])
        return left

    def unary(self):
        tok = self.peek()
        if tok[1] in ('-', '+') and tok[0] == 'op':
            self.take()
            operand = self.unary()
            return Node('neg' if tok[1] == '-' else 'pos', None, [operand], self.src[tok[2]:self.toks[self.i - 1][3]])
        return self.primary()

    def primary(self):
        kind, text, start, end = self.take()
        if kind == 'str':
            return Node('lit', text[1:-1].replace('""', '"'), src=text)
        if kind == 'num':
            return Node('lit', float(text), src=text)
        if kind in ('measure', 'colref', 'tableref'):
            return Node('ref', text, src=text)
        if kind == 'op' and text == '(':
            inner = self.expr(0)
            self.take(')')
            return inner
        if kind == 'name' and text.upper() == 'VAR' and self.peek()[0] == 'name':
            # expression-scoped VAR a = ... [VAR b = ...] RETURN expr (additive)
            binds = []
            while True:
                name = self.take()[1]
                self.take('=')
                binds.append((name, self.expr(0)))
                if self.peek()[0] == 'name' and self.peek()[1].upper() == 'VAR':
                    self.take()
                    continue
                break
            ret = self.take()
            if ret[1].upper() != 'RETURN':
                raise SyntaxError(f'expected RETURN got {ret[1]!r}')
            body = self.expr(0)
            return Node('let', binds, [body], self.src[start:self.toks[self.i - 1][3]])
        if kind == 'name':
            if self.peek()[1] == '(':
                self.take('(')
                args = []
                if self.peek()[1] != ')':
                    args.append(self.expr(0))
                    while self.peek()[1] == ',':
                        self.take(',')
                        args.append(self.expr(0) if self.peek()[1] not in (',', ')') else Node('lit', BLANK, src=''))
                self.take(')')
                return Node('call', text.upper(), args, self.src[start:self.toks[self.i - 1][3]])
            return Node('var', text, src=text)
        raise SyntaxError(f'unexpected {text!r} at {self.src[start:start + 40]!r}')


def _format_hash(value, pattern: str) -> str:
    """FORMAT for patterns with `#` digit placeholders or `,` grouping (additive): "0.#", "0.##",
    "#,##0", "#,##0.0". Optional decimals are dropped when zero; DAX keeps the decimal point ("3.")."""
    sections = pattern.split(';')
    negative = value < 0
    section, v = sections[0], value
    if negative and len(sections) > 1:
        section, v = sections[1], abs(value)
    if value == 0 and len(sections) > 2:
        section = sections[2]
    m = re.fullmatch(r'([^0#,]*)([0#,]+)(?:\.([0#]+))?(%?)(.*)', section)
    if not m:
        raise ValueError(f'unsupported FORMAT pattern {pattern}')
    prefix, intpat, decpat, pct, suffix = m.groups()
    decpat = decpat or ''
    if pct:
        v *= 100
    decimals = len(decpat)
    factor = 10 ** decimals
    rounded = math.floor(abs(v) * factor + 0.5 + 1e-9) / factor
    text = f'{rounded:.{decimals}f}'
    ipart, _, dpart = text.partition('.')
    required = len(decpat.rstrip('#'))
    dpart = dpart[:required] + dpart[required:].rstrip('0')
    if ipart == '0' and intpat.replace(',', '').startswith('#') and '0' not in intpat:
        ipart = ''
    if ',' in intpat and ipart:
        ipart = f'{int(ipart):,}'
    body = ipart + ('.' + dpart if decpat else '')
    sign = '-' if negative and len(sections) == 1 and rounded != 0 else ''
    return f'{prefix}{sign}{body}{pct}{suffix}'


def format_dax(value, pattern: str) -> str:
    """FORMAT for "0", "0.0", "0%", "0.0%", "+0.0;-0.0" style patterns (half away from zero)."""
    if value is BLANK:
        return ''
    if '#' in pattern or ',' in pattern:
        return _format_hash(value, pattern)
    sections = pattern.split(';')
    negative = value < 0
    section, v = sections[0], value
    if negative and len(sections) > 1:
        section, v = sections[1], abs(value)
    if value == 0 and len(sections) > 2:
        section = sections[2]
    m = re.fullmatch(r'([^0#]*)([0#]+(?:\.[0#]+)?)(%?)(.*)', section)
    if not m:
        raise ValueError(f'unsupported FORMAT pattern {pattern}')
    prefix, digits, pct, suffix = m.groups()
    if pct:
        v *= 100
    decimals = len(digits.split('.')[1]) if '.' in digits else 0
    factor = 10 ** decimals
    rounded = math.copysign(math.floor(abs(v) * factor + 0.5 + 1e-9) / factor, v)
    sign = '-' if negative and len(sections) == 1 else ''
    return f'{prefix}{sign}{abs(rounded):.{decimals}f}{pct}{suffix}'


def to_text(v) -> str:
    if v is BLANK:
        return ''
    if isinstance(v, bool):
        return 'True' if v else 'False'
    if isinstance(v, float):
        if v == int(v) and abs(v) < 1e15:
            return str(int(v))
        return repr(float(f'{v:.15g}'))
    return str(v)


def _num(v):
    if v is BLANK:
        return 0.0
    if isinstance(v, bool):
        return 1.0 if v else 0.0
    return float(v)


def split_scoped(src: str):
    """Top-level VAR definitions and RETURN expression, ignoring VAR/RETURN nested in parentheses.
    A definition that itself starts with VAR (``VAR a = VAR x = ... RETURN ...``) is one nested block: its inner
    VARs are skipped and the next top-level RETURN closes it."""
    toks = tokenize(src)
    depth, defs, ret_at, cur, nest, first, i = 0, {}, None, None, 0, -1, 0
    while i < len(toks):
        kind, text, start, end = toks[i]
        if text in ('(', '{'):
            depth += 1
        elif text in (')', '}'):
            depth -= 1
        elif depth == 0 and kind == 'name' and text.upper() in ('VAR', 'RETURN'):
            if text.upper() == 'VAR' and cur is not None and (i == first or nest > 0):
                if i == first:
                    nest = 1
                i += 3
                continue
            if text.upper() == 'RETURN' and nest > 0:
                nest -= 1
                i += 1
                continue
            if cur is not None:
                defs[cur[0]] = src[cur[1]:start].strip()
                cur = None
            if text.upper() == 'RETURN':
                ret_at = end
                break
            if i + 2 < len(toks) and toks[i + 2][1] == '=':
                cur = (toks[i + 1][1], toks[i + 2][3])
                i += 3
                first = i
                continue
        i += 1
    if cur is not None:
        defs[cur[0]] = src[cur[1]:].strip()
    return defs, (src[ret_at:].strip() if ret_at is not None else src.strip())


class DaxEval:
    def __init__(self, source: str, values: dict, scoped: bool = False):
        src = strip_comments(source)
        if scoped:
            self.defs, self.ret = split_scoped(src)
        else:
            split = re.split(r'^\s*RETURN\b', src, maxsplit=1, flags=re.MULTILINE)
            body, ret = split if len(split) == 2 else ('', src)
            pieces = re.split(r'\bVAR\s+(\w+)\s*=\s*', body)
            self.defs = {pieces[i]: pieces[i + 1].strip() for i in range(1, len(pieces), 2)}
            self.ret = ret.strip()
        self.values = {norm(k): v for k, v in values.items()}
        self.cache = {}
        self.used = set()
        self.scopes = []   # expression-scoped VARs (innermost last): name -> [node, evaluated?, value]
        self.rows = []     # row contexts of generated tables

    def render(self):
        return to_text(self.run(self.ret))

    def run(self, text):
        return self.ev(Parser(text).parse())

    def lookup(self, node):
        key = norm(node.src)
        if key in self.values:
            self.used.add(key)
            return True, self.values[key]
        return False, None

    def ev(self, n: Node):
        hit, val = self.lookup(n)
        if hit:
            return val
        k = n.kind
        if k == 'lit':
            return n.value
        if k == 'var':
            name = n.value
            for scope in reversed(self.scopes):
                if name in scope:
                    cell = scope[name]
                    if not cell[1]:
                        cell[2], cell[1] = self.ev(cell[0]), True
                    return cell[2]
            if name.upper() == 'TRUE':
                return True
            if name.upper() == 'FALSE':
                return False
            if name not in self.defs:
                raise KeyError(f'no value or VAR for {name}')
            if name not in self.cache:
                self.cache[name] = self.run(self.defs[name])
            return self.cache[name]
        if k == 'ref':
            for row in reversed(self.rows):
                if n.src in row:
                    return row[n.src]
            raise KeyError(f'no value for {n.src}')
        if k == 'not':
            return not bool(self.ev(n.args[0]))
        if k == 'let':
            self.scopes.append({name: [node, False, None] for name, node in n.value})
            try:
                return self.ev(n.args[0])
            finally:
                self.scopes.pop()
        if k == 'neg':
            v = self.ev(n.args[0])
            return BLANK if v is BLANK else -_num(v)
        if k == 'pos':
            return self.ev(n.args[0])
        if k == 'bin':
            return self.binary(n)
        if k == 'call':
            return self.call(n)
        raise ValueError(k)

    def _in_row(self, row, node):
        self.rows.append(row)
        try:
            return self.ev(node)
        finally:
            self.rows.pop()

    def binary(self, n):
        op = n.value
        if op == '&&':
            return bool(self.ev(n.args[0])) and bool(self.ev(n.args[1]))
        if op == '||':
            return bool(self.ev(n.args[0])) or bool(self.ev(n.args[1]))
        a, b = self.ev(n.args[0]), self.ev(n.args[1])
        if op == '&':
            return to_text(a) + to_text(b)
        if op in ('+', '-', '*', '/', '^'):
            if a is BLANK and b is BLANK:
                return BLANK
            if op in ('*', '/') and (a is BLANK or (op == '*' and b is BLANK)):
                return BLANK
            x, y = _num(a), _num(b)
            # Lazy: an eager dict evaluates every operator, e.g. 0 ** -1 for `0 * -1` or overflowing powers, and raises.
            return {'+': lambda: x + y, '-': lambda: x - y, '*': lambda: x * y, '/': lambda: (x / y if y else math.nan if x == 0 else math.copysign(math.inf, x)), '^': lambda: x ** y}[op]()
        # comparisons: BLANK compares as 0 against numbers and "" against text, except with ==; text ignores case
        if op == '==' and (a is BLANK) != (b is BLANK):
            return False
        if isinstance(a, str) or isinstance(b, str):
            x, y = to_text(a).casefold(), to_text(b).casefold()
        else:
            x, y = _num(a), _num(b)
        return {'=': x == y, '==': x == y, '<>': x != y, '<': x < y, '>': x > y, '<=': x <= y, '>=': x >= y}[op]

    def call(self, n):
        f, a = n.value, n.args
        if f == 'TRUE':
            return True
        if f == 'FALSE':
            return False
        if f == 'BLANK':
            return BLANK
        if f == 'IF':
            return self.ev(a[1]) if self.ev(a[0]) else (self.ev(a[2]) if len(a) > 2 else BLANK)
        if f == 'SWITCH':
            subject = self.ev(a[0])
            pairs = a[1:]
            for i in range(0, len(pairs) - 1, 2):
                cand = self.ev(pairs[i])
                same = (subject is cand) or (to_text(subject).casefold() == to_text(cand).casefold() if isinstance(subject, str) or isinstance(cand, str) else _num(subject) == _num(cand) and subject is not BLANK)
                if same:
                    return self.ev(pairs[i + 1])
            return self.ev(pairs[-1]) if len(pairs) % 2 == 1 else BLANK
        if f == 'NOT':
            return not bool(self.ev(a[0]))
        if f == 'ISBLANK':
            return self.ev(a[0]) is BLANK
        if f == 'FORMAT':
            return format_dax(self.ev(a[0]), self.ev(a[1]))
        if f == 'ABS':
            v = self.ev(a[0])
            return BLANK if v is BLANK else abs(_num(v))
        if f == 'DIVIDE':
            x, y = self.ev(a[0]), self.ev(a[1])
            alt = self.ev(a[2]) if len(a) > 2 else BLANK
            if x is BLANK:
                return BLANK  # DAX: a BLANK numerator gives BLANK
            return alt if y is BLANK or _num(y) == 0 else _num(x) / _num(y)
        if f == 'IFERROR':
            try:
                v = self.ev(a[0])
            except (ValueError, ArithmeticError):
                return self.ev(a[1])
            return self.ev(a[1]) if isinstance(v, float) and not math.isfinite(v) else v
        if f == 'VALUE':
            return float(to_text(self.ev(a[0])))
        if f == 'SUBSTITUTE':
            return to_text(self.ev(a[0])).replace(to_text(self.ev(a[1])), to_text(self.ev(a[2])))
        if f == 'PATHITEM':
            parts = to_text(self.ev(a[0])).split('|')
            i = int(_num(self.ev(a[1])))
            return parts[i - 1] if 1 <= i <= len(parts) else BLANK
        if f in ('MAX', 'MIN') and len(a) == 2:
            x, y = self.ev(a[0]), self.ev(a[1])
            return (max if f == 'MAX' else min)(_num(x), _num(y))
        # ---- additive scalar functions
        if f == 'UPPER':
            return to_text(self.ev(a[0])).upper()
        if f == 'LOWER':
            return to_text(self.ev(a[0])).lower()
        if f == 'ROUND':
            v = self.ev(a[0])
            if v is BLANK:
                return BLANK
            d = int(_num(self.ev(a[1]))) if len(a) > 1 else 0
            factor = 10 ** d
            return math.copysign(math.floor(abs(_num(v)) * factor + 0.5 + 1e-9) / factor, _num(v))
        if f in ('INT', 'TRUNC'):
            v = _num(self.ev(a[0]))
            return float(math.floor(v) if f == 'INT' else math.trunc(v))
        if f == 'MOD':
            x, y = _num(self.ev(a[0])), _num(self.ev(a[1]))
            return x - y * math.floor(x / y)
        if f == 'SQRT':
            return math.sqrt(_num(self.ev(a[0])))
        if f == 'PI':
            return math.pi
        if f in ('COS', 'SIN'):
            return (math.cos if f == 'COS' else math.sin)(_num(self.ev(a[0])))
        if f == 'LEN':
            return float(len(to_text(self.ev(a[0]))))
        if f in ('LEFT', 'RIGHT'):
            t, k2 = to_text(self.ev(a[0])), int(_num(self.ev(a[1]))) if len(a) > 1 else 1
            return t[:k2] if f == 'LEFT' else (t[-k2:] if k2 else '')
        if f == 'REPT':
            return to_text(self.ev(a[0])) * int(_num(self.ev(a[1])))
        # ---- additive generated tables (rows are dicts keyed by column reference, e.g. "[Value]")
        if f == 'GENERATESERIES':
            start, end = _num(self.ev(a[0])), _num(self.ev(a[1]))
            step = _num(self.ev(a[2])) if len(a) > 2 else 1.0
            out, v = [], start
            while v <= end + 1e-9:
                out.append({'[Value]': v})
                v += step
            return out
        if f == 'FILTER':
            table = self.ev(a[0])
            return [row for row in table if self._in_row(row, a[1])]
        if f == 'COUNTROWS':
            return float(len(self.ev(a[0])))
        if f == 'CONCATENATEX':
            table = list(self.ev(a[0]))
            delim = to_text(self.ev(a[2])) if len(a) > 2 else ''
            if len(a) > 3:
                keys = [(self._in_row(row, a[3]), row) for row in table]
                desc = len(a) > 4 and norm(a[4].src).upper() == 'DESC'
                table = [row for _, row in sorted(keys, key=lambda kv: kv[0], reverse=desc)]
            return delim.join(to_text(self._in_row(row, a[1])) for row in table)
        raise KeyError(f'no value for {norm(n.src)[:120]}')
