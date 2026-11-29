import unittest

import numpy as np
import torch

from evaluate import WINDOWS, aggregate, paired_contrast, run
from games import Batch, Bayes, HORIZON, SOURCE, TARGET, features, likelihood, predicate
from learn import KINDS, Policy, train


class TransferTests(unittest.TestCase):
    def test_joint_evidence_matches_manual_enumeration(self):
        truth = np.array([[[True, False], [False, True]]])
        prior = np.array([[.3, .7]])
        hints = np.array([[[.8, .2], [.2, .8]]])
        strategy = np.array([[[[.9, .1], [.4, .6]]]])
        masses = likelihood(prior, hints, truth, strategy)
        np.testing.assert_allclose(masses[0, 0, 0, 0], [.7 * .2 * .4, .3 * .8 * .9])
        np.testing.assert_allclose(masses.sum(), 1)

    def test_all_rule_families_have_positive_evidence(self):
        for family in SOURCE + TARGET:
            rules = predicate(family)
            self.assertTrue(rules.any(axis=0).all() and (~rules).any(axis=0).all())
            batch = Batch(family, 219, 4, "decoy")
            self.assertTrue((batch.templates > 0).all())
            np.testing.assert_allclose(batch.templates.sum(axis=(2, 3, 4)), 1)

    def test_passes_do_not_reveal_truth(self):
        batch = Batch("blocks", 98, 8, "switch")
        hint, claim, models, _, truth = batch.round(0, np.zeros(8))
        action = torch.zeros(8, dtype=torch.bool)
        for kind in KINDS:
            model = Policy(kind)
            obs = features(models, batch.stakes)
            memory = model.initial(8)
            first = model.update(obs, action, torch.from_numpy(truth), memory)
            second = model.update(obs, action, torch.from_numpy(~truth), memory)
            torch.testing.assert_close(first, second)
        for name in ("table", "bayes", "hazard", "discount"):
            first, second = Bayes(name, batch), Bayes(name, batch)
            first.update(hint, claim, models, action.numpy(), truth.astype(int))
            second.update(hint, claim, models, action.numpy(), (~truth).astype(int))
            np.testing.assert_array_equal(first.probability(hint, claim, models),
                second.probability(hint, claim, models))

    def test_regret_is_paired_and_switch_window_follows_actual_change(self):
        batch = Batch("nested", 620, 16, "switch")
        rows = run(batch, "bayes")
        hazard = run(batch, "hazard")
        self.assertTrue((rows[:, :, 1] >= 0).all())
        for results in (rows, hazard):
            np.testing.assert_allclose(
                (results[:, :, 1] + results[:, :, 4])[0],
                (rows[:, :, 1] + rows[:, :, 4])[0])
        totals = aggregate(rows, batch)
        self.assertEqual(totals.shape, (16, 6, len(WINDOWS) + 2))
        for i, switch in enumerate(batch.switch):
            np.testing.assert_allclose(totals[i, :, -1], rows[i, switch:switch + 8].mean(axis=0))
        identical = paired_contrast([{"one": totals[None], "two": totals[None]}], "one", "two", draws=30)
        self.assertEqual(identical["delta"], [0.] * (len(WINDOWS) + 1))

    def test_reward_training_changes_weights_and_freezes_inference(self):
        for kind in KINDS:
            torch.manual_seed(8)
            init = Policy(kind)
            trained, curve = train(kind, 8, 2, 8)
            self.assertEqual(len(curve), 2)
            self.assertTrue(np.isfinite(curve).all())
            self.assertTrue(all(not p.requires_grad for p in trained.parameters()))
            self.assertTrue(any(not torch.equal(a, b)
                for a, b in zip(init.parameters(), trained.parameters())))
            batch = Batch("incidence", 21, 8, "reactive")
            self.assertEqual(run(batch, kind, trained).shape, (8, HORIZON, 6))


if __name__ == "__main__":
    torch.set_num_threads(1)
    unittest.main()
