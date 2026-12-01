#!/usr/bin/env python3
"""LifeSim 0.2: longitudinal scoring and exploratory calibration; stdlib only."""
import argparse, csv, json, math, random, statistics
from pathlib import Path
from core_v01 import ATTRS, STRATEGIES, interactions, allocate, Player, life_year, event, clamp

DIMENSIONS = {
 '经济': {'财富':.45,'技能':.25,'学历':.12,'人脉':.18},
 '学术': {'智力':.20,'学识':.32,'创造':.30,'意志':.18},
 '社会': {'社交':.24,'人脉':.26,'表达':.22,'性格':.18,'外表':.10},
 '幸福': {'情绪':.32,'健康':.26,'性格':.17,'审美':.10,'社交':.15},
 '自我实现': {'创造':.24,'意志':.20,'适应':.19,'学识':.14,'技能':.13,'精力':.10},
 '生存': {'长寿':.28,'健康':.32,'精力':.20,'适应':.20},
}
PROFILES = {
 '综合': {'经济':.18,'学术':.17,'社会':.16,'幸福':.21,'自我实现':.17,'生存':.11},
 '经济成功': {'经济':.60,'社会':.16,'自我实现':.10,'幸福':.08,'生存':.06},
 '学术成功': {'学术':.64,'自我实现':.20,'经济':.08,'幸福':.08},
 '社会成功': {'社会':.63,'幸福':.16,'经济':.13,'自我实现':.08},
 '幸福人生': {'幸福':.65,'生存':.16,'社会':.12,'自我实现':.07},
 '自我实现': {'自我实现':.65,'学术':.15,'幸福':.12,'生存':.08},
}
DEFAULT = {'lifetime':.50,'final':.20,'milestone':.30,'temperature':8.,'longevity_bonus':.06,
           'event_strength':1.,'interaction_strength':1.}

def dimension(stats):
    return {name:sum(stats[k]*w for k,w in weights.items()) for name,weights in DIMENSIONS.items()}

def profile_score(dim, profile):
    return sum(dim[k]*v for k,v in PROFILES[profile].items())

def percentile_score(v, values):
    if len(values)<2:return .5
    return (sum(x<v for x in values)+.5*(sum(x==v for x in values)-1))/(len(values)-1)

def run(n=60, seed=42, config=None, history=False):
    cfg={**DEFAULT,**(config or {})}; rng=random.Random(seed)
    rules=interactions(seed)
    # Coefficients are structural hypotheses; a scalar controls their magnitude.
    rules={k:(max(-1,min(1,v[0]*cfg['interaction_strength'])),v[1]) for k,v in rules.items()}
    styles=list(STRATEGIES); players=[]; ledger={}; milestones={}; trajectory={}
    for i in range(n):
        style=styles[i%len(styles)]; pts=allocate(rng,style)
        stats={k:clamp(rng.gauss(25,8)) for k in ATTRS}
        stats['财富']=clamp(rng.gauss(12,10)); stats['学历']=0
        p=Player(f'P{i+1:03d}',style,pts,stats)
        players.append(p); ledger[p.name]={q:0. for q in PROFILES}; milestones[p.name]={q:0. for q in PROFILES}; trajectory[p.name]=[]
    for year in range(116):
        active=[p for p in players if p.alive]
        if not active:break
        for p in active:
            life_year(p,rng)
            dim=dimension(p.stats)
            for q in PROFILES:ledger[p.name][q]+=profile_score(dim,q)
            if history:trajectory[p.name].append({'age':year,'dimensions':dim.copy()})
        for _ in range(max(1,len(active)//2)):
            before={p.name:(p.wins,p.losses) for p in active}
            event(players,rules,rng)
            for p in active:
                dw=p.wins-before[p.name][0]; dl=p.losses-before[p.name][1]
                # Capped additive achievement score, not a substitute for the full event history.
                if dw or dl:
                    for q in PROFILES:
                        milestones[p.name][q]+=cfg['event_strength']*(dw*.65-dl*.15)
    rows=[]
    for p in players:
        out={'player':p.name,'strategy':p.strategy,'age':p.age,'wins':p.wins,'losses':p.losses}
        out['talents']=p.talents.copy(); out['final_attributes']=p.stats.copy()
        for q in PROFILES:
            lifetime=ledger[p.name][q]/max(1,p.years)
            final=profile_score(dimension(p.stats),q)
            # Achievement saturates to avoid event count dominating and death bias.
            m=50+40*math.tanh(milestones[p.name][q]/max(8,p.years*.18))
            longevity=cfg['longevity_bonus']*min(p.age,100)
            out[q]=cfg['lifetime']*lifetime+cfg['final']*final+cfg['milestone']*m+longevity
        if history:out['trajectory']=trajectory[p.name]
        rows.append(out)
    rows.sort(key=lambda r:r['综合'],reverse=True)
    hi=max(r['综合'] for r in rows)
    exp=[math.exp((r['综合']-hi)/cfg['temperature']) for r in rows]; total=sum(exp)
    for r,e in zip(rows,exp):r['relative_probability']=e/total
    champions={q:max(rows,key=lambda r:r[q])['player'] for q in PROFILES}
    return {'config':cfg,'seed':seed,'players':rows,'champions':champions,'interaction_count':len(rules)}

def metrics(results):
    strategies=list(STRATEGIES)
    wins={s:0 for s in strategies}; scores={s:[] for s in strategies}
    for res in results:
        wins[res['players'][0]['strategy']]+=1
        for p in res['players']:scores[p['strategy']].append(p['综合'])
    rates={s:wins[s]/len(results) for s in strategies}
    # Uniformity is a diagnostic only, not a requirement for real-world calibration.
    target=1/len(strategies)
    disparity=sum((rates[s]-target)**2 for s in strategies)
    return {'win_rates':rates,'strategy_mean_scores':{s:statistics.mean(scores[s]) for s in strategies},
            'win_rate_disparity':disparity,'min_win_rate':min(rates.values())}

def calibrate(seed=42,trials=30,players=36,candidates=12):
    if trials<2:raise ValueError('trials must be >= 2')
    rng=random.Random(seed); train_seeds=[seed+1000+i for i in range(trials)]
    test_seeds=[seed+100000+i for i in range(trials)]
    proposals=[DEFAULT.copy()]
    for _ in range(candidates-1):
        l=rng.uniform(.35,.65); f=rng.uniform(.10,.35); m=1-l-f
        if m<.10: m=.10; z=l+f+m; l,f,m=l/z,f/z,m/z
        proposals.append({**DEFAULT,'lifetime':l,'final':f,'milestone':m,
                          'event_strength':rng.uniform(.65,1.3),
                          'interaction_strength':rng.uniform(.6,1.0),
                          'longevity_bonus':rng.uniform(.025,.075)})
    scored=[]
    for c in proposals:
        met=metrics([run(players,s,c) for s in train_seeds])
        # Soft regularizer: no forced equality; report the actual tradeoff.
        objective=met['win_rate_disparity']+.01*sum((c[k]-DEFAULT[k])**2 for k in ('lifetime','final','milestone'))
        scored.append((objective,c,met))
    scored.sort(key=lambda t:t[0]); _,best,train=scored[0]
    test=metrics([run(players,s,best) for s in test_seeds])
    baseline=metrics([run(players,s,DEFAULT) for s in test_seeds])
    return {'best_config':best,'train':train,'holdout':test,'baseline_holdout':baseline,
            'candidates':candidates,'train_trials':trials,'holdout_trials':trials,
            'warning':'Exploratory game calibration, not empirical social-science validation.'}

def save(result,folder):
    out=Path(folder);out.mkdir(parents=True,exist_ok=True)
    (out/'results.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    if 'players' in result:
        keys=['player','strategy','age','wins','losses',*PROFILES,'relative_probability']
        with (out/'ranking.csv').open('w',encoding='utf-8-sig',newline='') as f:
            w=csv.DictWriter(f,fieldnames=keys);w.writeheader();w.writerows({k:p[k] for k in keys} for p in result['players'])

def main():
    ap=argparse.ArgumentParser(description='LifeSim v0.2: simulation and exploratory calibration')
    ap.add_argument('--players',type=int,default=36);ap.add_argument('--seed',type=int,default=42)
    ap.add_argument('--calibrate',action='store_true');ap.add_argument('--trials',type=int,default=20)
    ap.add_argument('--candidates',type=int,default=10);ap.add_argument('--output',default='output')
    ap.add_argument('--config',help='JSON config file');ap.add_argument('--history',action='store_true')
    ap.add_argument('--rules',action='store_true')
    args=ap.parse_args()
    if not 2<=args.players<=1000:ap.error('players must be 2..1000')
    if args.calibrate:
        result=calibrate(args.seed,args.trials,args.players,args.candidates)
        save(result,args.output);print(json.dumps(result,ensure_ascii=False,indent=2))
    else:
        cfg=json.loads(Path(args.config).read_text(encoding='utf-8')) if args.config else None
        result=run(args.players,args.seed,cfg,args.history)
        save(result,args.output)
        for i,p in enumerate(result['players'][:10],1):
            print(f"{i:2} {p['player']} {p['strategy']} age={p['age']} score={p['综合']:.2f} relative={p['relative_probability']:.2%}")
        print('Champions:',result['champions'])
    if args.rules:
        for (a,b),(v,mechanism) in sorted(interactions(args.seed).items()):print(a,b,f'{v:+.3f}',mechanism)
if __name__=='__main__':main()
