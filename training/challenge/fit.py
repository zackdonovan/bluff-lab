import json,numpy as np
from pathlib import Path
p=Path('training/challenge')
plan=json.loads((p/'plan.json').read_text())
def load(name):
 r=json.loads((p/(name+'.json')).read_text())['records'];r=[v for v in r if v['valid']]
 return np.array([v['x'] for v in r]),np.array([v['target'] for v in r])
X,y=load('train');V,t=load('validation')
scores=[];models=[]
for alpha in plan['ridgeCandidates']:
 # normalize non-bias columns using training-only RMS; encode scaling into exported coefficients
 scale=np.sqrt(np.mean(X*X,axis=0));scale[scale<1e-8]=1
 A=X/scale;reg=np.eye(X.shape[1])*alpha*len(X);reg[0,0]=0
 w=np.linalg.solve(A.T@A+reg,A.T@y)/scale
 mse=float(np.mean((V@w-t)**2))
 scores.append({'alpha':alpha,'validationMSE':mse,'validationChallengeRate':float(np.mean(V@w>0))})
 models.append(w)
i=int(np.argmin([v['validationMSE'] for v in scores]))
model={'format':'coup-challenge-advantage-v1','players':2,'weights':models[i].tolist(),'training':{'plan':plan,'trainStates':len(y),'validationStates':len(t),'candidates':scores,'selectedAlpha':scores[i]['alpha'],'validationPassOnlyMSE':float(np.mean(t*t))}}
(p/'model.json').write_text(json.dumps(model,indent=2))
print(json.dumps(model['training'],indent=2))
