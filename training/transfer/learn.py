"""Small reward-trained policies. Online state is built only from past observations."""

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from games import Batch, HORIZON, SOURCE, features

OBS = 16
TOKEN = OBS + 3
WIDTH = 32
KINDS = ("static", "history", "gru", "belief-gru", "attention", "belief-policy")


class Policy(nn.Module):
    def __init__(self, kind):
        super().__init__()
        self.kind = kind
        context_dim = 0
        if kind == "history":
            context_dim = 2 * TOKEN
        if kind in ("gru", "belief-gru", "belief-policy"):
            self.recurrent = nn.GRUCell(TOKEN, WIDTH)
            context_dim = WIDTH
        if kind == "attention":
            self.key_value = nn.Linear(TOKEN, 2 * WIDTH)
            self.query = nn.Linear(OBS, WIDTH)
            self.position = nn.Parameter(torch.zeros(12, WIDTH))
            self.attention = nn.MultiheadAttention(WIDTH, 2, batch_first=True)
            self.norm = nn.LayerNorm(WIDTH)
            context_dim = WIDTH
        self.trunk = nn.Sequential(nn.Linear(OBS + context_dim, WIDTH), nn.Tanh())
        self.actor = None if kind == "belief-policy" else nn.Linear(WIDTH, 1)
        self.critic = nn.Linear(WIDTH, 1)
        self.belief = nn.Linear(WIDTH, 1) if kind in ("belief-gru", "belief-policy") else None
        if self.actor is not None:
            nn.init.zeros_(self.actor.weight)
            nn.init.zeros_(self.actor.bias)
        if kind == "belief-policy":
            nn.init.zeros_(self.belief.weight)
            nn.init.zeros_(self.belief.bias)

    def initial(self, count):
        if self.kind == "history":
            return torch.zeros(count, 2 * TOKEN)
        if self.kind in ("gru", "belief-gru", "belief-policy"):
            return torch.zeros(count, WIDTH)
        if self.kind == "attention":
            return torch.zeros(count, 1, 2 * WIDTH)
        return None

    def read(self, obs, memory):
        context = memory
        if self.kind == "attention":
            key, value = memory.chunk(2, dim=-1)
            query = self.query(obs)[:, None]
            context, _ = self.attention(query, key + self.position[-key.shape[1]:], value,
                need_weights=False)
            context = self.norm(context[:, 0])
        hidden = self.trunk(obs if context is None else torch.cat([obs, context], dim=-1))
        belief = None if self.belief is None else obs[:, 6] - obs[:, 7] + self.belief(hidden)[:, 0]
        stakes = obs[:, -2:] + 1
        p = obs[:, 6].exp() if self.actor is not None else belief.sigmoid()
        value = p * stakes[:, 0] - (1 - p) * stakes[:, 1]
        logit = 3 * value + self.actor(hidden)[:, 0] if self.actor is not None else 6 * value
        return logit, self.critic(hidden)[:, 0], belief

    def update(self, obs, action, feedback, memory, context="full"):
        if context == "claims-only":
            action, feedback = torch.zeros_like(action), torch.zeros_like(feedback)
        token = torch.cat([obs, torch.stack([action, action & (feedback == 0),
            action & (feedback == 1)], dim=-1)], dim=-1)
        if self.kind == "history":
            fast, slow = memory.chunk(2, dim=-1)
            return torch.cat([.65 * fast + .35 * token, .94 * slow + .06 * token], dim=-1)
        if self.kind in ("gru", "belief-gru", "belief-policy"):
            return self.recurrent(token, memory)
        if self.kind == "attention":
            return torch.cat([memory[:, -11:], self.key_value(token)[:, None]], dim=1)
        return None


def train(kind, seed, updates, count, single_family=None, progress=None):
    torch.manual_seed(seed)
    rng = np.random.default_rng(seed)
    model = Policy(kind)
    optimizer = torch.optim.Adam(model.parameters(), lr=.002)
    curve = []
    for step in range(updates):
        family = single_family or SOURCE[step % len(SOURCE)]
        batch = Batch(family, int(rng.integers(2**31)), count, "source")
        memory = model.initial(count)
        calls = np.zeros(count)
        logits, values, beliefs, rewards, actions, feedbacks = [], [], [], [], [], []
        for time in range(HORIZON):
            _, _, models, _, truth = batch.round(time, calls)
            obs = features(models, batch.stakes)
            logit, value, belief = model.read(obs, memory)
            action = torch.rand(count) < logit.detach().sigmoid()
            feedback = torch.as_tensor(truth.astype(int)) * action
            memory = model.update(obs, action, feedback, memory)
            reward = action * torch.as_tensor(np.where(truth, -batch.stakes[:, 1],
                batch.stakes[:, 0]), dtype=torch.float32)
            calls += action.numpy()
            logits.append(logit)
            values.append(value)
            beliefs.append(belief)
            rewards.append(reward)
            actions.append(action)
            feedbacks.append(feedback)

        logit, value, reward, action = map(torch.stack, (logits, values, rewards, actions))
        with torch.no_grad():
            next_values = torch.cat([value[1:], torch.zeros_like(value[:1])])
            residuals = reward + .985 * next_values - value
            next_advantage = torch.zeros(count)
            advantages = []
            for residual in reversed(residuals):
                next_advantage = residual + .985 * .85 * next_advantage
                advantages.append(next_advantage)
            advantage = torch.stack(advantages[::-1])
            target = value + advantage
            standardized = (advantage - advantage.mean()) / advantage.std().clamp_min(.01)
        log_prob = -F.binary_cross_entropy_with_logits(logit, action.float(), reduction="none")
        entropy = F.binary_cross_entropy_with_logits(logit, logit.sigmoid())
        loss = -(log_prob * standardized).mean() + .5 * F.mse_loss(value, target) - .035 * entropy
        if model.belief is not None:
            truth = torch.stack(feedbacks)
            belief_loss = F.binary_cross_entropy_with_logits(torch.stack(beliefs)[action],
                (1 - truth[action]).float(), reduction="sum") / action.sum().clamp_min(1)
            loss = loss + .5 * belief_loss
        optimizer.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(), 1.)
        optimizer.step()
        curve.append(float(reward.mean()))
        if progress and (step + 1) % 100 == 0:
            progress(step + 1, float(np.mean(curve[-100:])))
    return model.eval().requires_grad_(False), curve
