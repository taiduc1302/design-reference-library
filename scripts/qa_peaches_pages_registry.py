"""Measure registry for the Production and Tabular View pages (used by scripts/qa_fidelity_peaches_pages.py).

Each spec feeds DaxEval(scoped=True) with the base values the adaptation's page model computes
(components/fidelity/peaches-dashboard/peaches-page-production.mjs, `computePage`). Only model-dependent
VARs (CALCULATE / TOPN / CONCATENATEX over the model, POWER) are supplied; every IF/SWITCH/FORMAT,
string assembly and the measures' inline chart scripts run from the pinned DAX. CDN media are mapped to
the same placeholder art the adaptation draws (the page model's `media`).
"""
from __future__ import annotations


def _f(v):
    return None if v is None else float(v)


def _kpi2(m):
    k = m['kpi2']
    return {'_SelMetric': m['state']['prodMetric'], '_LatestYear': _f(k['latest']), '_MinYear': _f(k['minYear']), '_C1Name': k['c1Name'],
            '_TopVal': _f(k['topVal']), '_ProdVal': _f(k['prodVal']), '_ProdPrev': _f(k['prodPrev']), '_AreaVal': _f(k['areaVal']),
            '_AreaPrev': _f(k['areaPrev']), '_StartVal': _f(k['startVal']), '_CAGR': _f(k['cagr'])}


def _waffle(m):
    w = m['waffle']
    return {'_SelMetric': m['state']['prodMetric'], '_ViewMode': m['state']['viewMode'], '_LatestYear': _f(w['latest']),
            '_GrandProd': _f(w['grandProd']), '_GrandArea': _f(w['grandArea']), '_AllYieldScaled': _f(w['allYieldScaled']),
            '_ItemsStr': w['itemsStr'], '_YieldWaffleStr': w['yieldStr'], '_TableStr': w['tableStr']}


def _volume(m):
    v = m['volume']
    return {'_SelMetric': m['state']['prodMetric'], '_LatestYear': _f(v['latest']), '_ProdTotal': _f(v['prodTotal']), '_AreaTotal': _f(v['areaTotal']),
            '_ProdTopRaw': v['prodTopRaw'], '_ProdTopShare': _f(v['prodTopShare']), '_AreaTopRaw': v['areaTopRaw'], '_AreaTopShare': _f(v['areaTopShare']),
            '_YieldTopRaw': v['yieldTopRaw'], '_YieldTopVal': _f(v['yieldTopVal']), '_ProdTop2Raw': v['prodTop2Raw']}


def _tabular(m):
    t = m['tabular']
    return {'_Year': _f(t['year']), '_GrandProd': _f(t['grandProd']), '_TotalCountries': _f(t['totalCountries']),
            '_CountryJSON': t['countryJSON'], '_FV': t['fv']}


def _cover(m):
    c = m['cover']
    return {'_LatestYear': _f(c['latest']), '_EarliestYear': _f(c['earliest']), '_TotalProd': _f(c['totalProd']), '_TotalArea': _f(c['totalArea']),
            '_ExportVal': _f(c['exportVal']), '_ImportVal': _f(c['importVal'])}


def register(MEASURES, STATES):
    MEASURES.update({
        'kpi2': {'dax': 'dax/Page-2---000---KPI-Row.dax', 'page': 'Production', 'values': _kpi2},
        'waffle': {'dax': 'dax/Page-2---001---Production-Waffle.dax', 'page': 'Production', 'values': _waffle},
        'volume': {'dax': 'dax/Page-2---002---Volume-Efficiency.dax', 'page': 'Production', 'values': _volume},
        'tabular': {'dax': 'dax/Page-4---001---Tabular-View.dax', 'page': 'Tabular View', 'values': _tabular},
        # Welcome cover: videos -> placeholder art, author/event branding -> neutral copy, mute / intro / logo blocks hidden
        # (all listed in the page model's `media`, applied to the reconstruction as plain substitutions).
        'cover': {'dax': 'dax/Page-0---001---Cover.dax', 'page': 'Welcome', 'values': _cover, 'background': '#0A0806'},
    })
    # base = Production / Waffle; importFlow = Harvested; yieldTable = Yield / Table / 2023; country = one country;
    # longLabels, sparse = problem states. (Tabular View ignores the Region slicer upstream.)
    STATES['Production'] = ['base', 'importFlow', 'yieldTable', 'yieldWaffle', 'country', 'longLabels', 'sparse']
    STATES['Tabular View'] = ['base', 'yieldTable', 'longLabels', 'sparse']
    STATES['Welcome'] = ['base', 'sparse']
