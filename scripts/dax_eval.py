#!/usr/bin/env python3
"""A small DAX expression evaluator for reconstructing upstream HTML measures in QA.

It covers the scalar subset the City Sustainability Scorecard's HTML measures use to assemble
markup: VAR/RETURN, string and number literals, `&`, arithmetic, comparisons, `&&`, `||`,
IF, SWITCH (including SWITCH(TRUE(), …)), NOT, ISBLANK, FORMAT, ABS, DIVIDE, IFERROR, VALUE,
PATHITEM, SUBSTITUTE, MIN/MAX (two arguments), TRUE(), FALSE(), BLANK().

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
  | (?P<num>\d+(?:\.\d+)?)
  | (?P<measure>\[[^\]]+\])
  | (?P<colref>'[^']+'\[[^\]]+\]|\w+\[[^\]]+\])
  | (?P<op>&&|\|\||<=|>=|<>|==|[&+\-*/=<>(),^])
  | (?P<name>[A-Za-z_][\w.]*)
""", re.VERBOSE | re.DOTALL)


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
        if kind in ('measure', 'colref'):
            return Node('ref', text, src=text)
        if kind == 'op' and text == '(':
            inner = self.expr(0)
            self.take(')')
            return inner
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


def format_dax(value, pattern: str) -> str:
    """FORMAT for "0", "0.0", "0%", "0.0%", "+0.0;-0.0" style patterns (half away from zero)."""
    if value is BLANK:
        return ''
    sections = pattern.split(';')
    negative = value < 0
    section, v = sections[0], value
    if negative and len(sections) > 1:
        section, v = sections[1], abs(value)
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


class DaxEval:
    def __init__(self, source: str, values: dict):
        src = '\n'.join(line for line in source.splitlines() if not line.strip().startswith(('//', '--')))
        split = re.split(r'^\s*RETURN\b', src, maxsplit=1, flags=re.MULTILINE)
        body, ret = split if len(split) == 2 else ('', src)
        pieces = re.split(r'\bVAR\s+(\w+)\s*=\s*', body)
        self.defs = {pieces[i]: pieces[i + 1].strip() for i in range(1, len(pieces), 2)}
        self.ret = ret.strip()
        self.values = {norm(k): v for k, v in values.items()}
        self.cache = {}
        self.used = set()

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
            raise KeyError(f'no value for {n.src}')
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
            x, y = _num(a), _num(b)
            # Lazy: an eager dict would evaluate 0 ** -1 for `0 * -1` and raise.
            return {'+': lambda: x + y, '-': lambda: x - y, '*': lambda: x * y, '/': lambda: (x / y if y else math.inf), '^': lambda: x ** y}[op]()
        # comparisons: BLANK compares as 0 against numbers and "" against text
        if isinstance(a, str) or isinstance(b, str):
            x, y = to_text(a), to_text(b)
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
                same = (subject is cand) or (to_text(subject) == to_text(cand) if isinstance(subject, str) or isinstance(cand, str) else _num(subject) == _num(cand) and subject is not BLANK)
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
                return self.ev(a[0])
            except (ValueError, ZeroDivisionError):
                return self.ev(a[1])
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
        raise KeyError(f'no value for {norm(n.src)[:120]}')
