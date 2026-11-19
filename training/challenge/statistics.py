import json,numpy as np
from pathlib import Path
p=Path('training/challenge');d=json.loads((p/'test.json').read_text());r=np.random.default_rng(872113);out=[]
def ci(x):
 a=np.asarray(x);means=a[r.integers(0,len(a),(5000,len(a)))].mean(axis=1)
 return np.quantile(means,[.025,.975]).tolist()
def ratio_ci(n,d):
 n=np.asarray(n);d=np.asarray(d);i=r.integers(0,len(n),(5000,len(n)))
 den=d[i].sum(axis=1);v=n[i].sum(axis=1)[den>0]/den[den>0]
 return np.quantile(v,[.025,.975]).tolist() if len(v) else None
for kind in d['plan']['testOpponents']:
 rows={x['variant']:x for x in d['rows'] if x['opponent']==kind};old=rows['original']['records'];new=rows['learned']['records']
 assert len(old)==len(new)==400
 assert all((a['seed'],a['focal'],a['starter'])==(b['seed'],b['focal'],b['starter']) for a,b in zip(old,new))
 # Refuse to silently count unresolved as losses
 assert all(x['finished'] for x in old+new)
 delta=np.array([int(b['win'])-int(a['win']) for a,b in zip(old,new)]).reshape(-1,4).mean(axis=1)
 item={'opponent':kind,'oldWinRate':rows['original']['wins']/400,'learnedWinRate':rows['learned']['wins']/400,'pairedWinDifference':float(delta.mean()),'pairedSeedBootstrap95':ci(delta),'variants':{}}
 for variant,records in [('original',old),('learned',new)]:
  clusters=[]
  for i in range(0,len(records),4):
   events=[e for g in records[i:i+4] for e in g['events']]
   calls=[e for e in events if e['challenge']]
   clusters.append([len(events),len(calls),sum(not e['truth'] for e in calls),sum(not e['truth'] for e in events)])
  z=np.array(clusters);item['variants'][variant]={'windows':int(z[:,0].sum()),'challenges':int(z[:,1].sum()),'caughtBluffs':int(z[:,2].sum()),'challengeRate':float(z[:,1].sum()/z[:,0].sum()),'challengeRate95':ratio_ci(z[:,1],z[:,0]),'precision':float(z[:,2].sum()/z[:,1].sum()) if z[:,1].sum() else None,'precision95':ratio_ci(z[:,2],z[:,1]),'sourceBluffRate':float(z[:,3].sum()/z[:,0].sum())}
 # Matched decisions use ORIGINAL trajectory observations, identical for both policies.
 events=[e for g in old for e in g['events']]
 item['matchedOriginalTrajectory']={'windows':len(events),'oldChallenges':sum(e['oldChallenge'] for e in events),'learnedChallenges':sum(e['newChallenge'] for e in events),'learnedCaughtBluffs':sum(e['newChallenge'] and not e['truth'] for e in events)}
 out.append(item)
(p/'statistics.json').write_text(json.dumps({'method':'5000 paired bootstrap resamples of deal-seed clusters (all four focal-seat/starter configurations stay together); marginal descriptive intervals, not multiplicity-adjusted','rows':out},indent=2))
for x in out:print(x['opponent'],x['pairedWinDifference'],x['pairedSeedBootstrap95'])
