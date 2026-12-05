import csv
import json

import write_recipes as W
from common import step_details


def test_every_recipe_has_servings_steps_and_exact_foods(tmp_path):
    out = tmp_path / 'r.csv'
    W.main([str(out), '--total', '700'])
    rows = list(csv.DictReader(open(out, encoding='utf-8')))
    assert len(rows) == 700
    assert len({r['title'].lower() for r in rows}) == 700
    for r in rows:
        lines, foods, steps = json.loads(r['ingredients']), json.loads(r['foods']), json.loads(r['directions'])
        assert int(r['servings']) >= 1 and steps and len(lines) == len(foods) >= 2
        assert all(g >= 0 for _, g in foods)
        assert 'extract' not in ' '.join(lines).replace('alcohol-free vanilla extract', '')
        assert 'minutes each side' not in ' '.join(steps)


def test_amounts_scale_with_servings():
    it = W.I('chicken', 150)
    assert it.line(1)[0] == '150 g chicken breast'
    assert it.line(4)[0] == '600 g chicken breast'
    assert W.I('olive_oil', 1, 'tsp').line(4)[0] == '4 tsp olive oil'
    assert W.I('egg', 2, 'pc').line(2)[0] == '4 eggs'


def test_steps_carry_time_and_heat():
    d = step_details('Add the chicken and cook over medium-high heat for 6 minutes, then turn it and cook for 6 minutes more.')
    assert d['minutes'] == 12 and d['heat'] == 'medium-high'
