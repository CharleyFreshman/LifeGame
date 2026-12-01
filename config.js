'use strict';
window.LifeConfig = {
  attributes: ['健康','体能','外表','智力','适应','创意','知识','技能','阅历','自律','韧性','情绪','表达','社交','人脉','财富','地位','信誉'],
  initialTalent: 20,
  lifespan: { mean: 75, logSigma: 0.13, min: 35, max: 115,
    effects: { '健康': 0.035, '体能': 0.025, '情绪': 0.015, '韧性': 0.015 },
    // Changes are relative to the baseline starting level 10.
    reference: 10
  },
  strongPairs: [
    ['健康', '体能', '体能维护健康'],
    ['外表', '社交', '外表促进交往'],
    ['智力', '知识', '认知促进求知'],
    ['适应', '韧性', '逆境增强韧性'],
    ['创意', '技能', '创意转化实践'],
    ['阅历', '自律', '经验改善自律'],
    ['情绪', '表达', '情绪影响表达'],
    ['人脉', '地位', '关系拓展机会'],
    ['财富', '信誉', '信用支撑交易']
  ],
  // Fixed game-design parameters; coefficients are hypotheses, not measured effects.
  model: { main: 0.7, secondary: 0.2, complement: 0.1, scoreScale: 0.25, contestCap: 0.25 },
  seed: 42
};
