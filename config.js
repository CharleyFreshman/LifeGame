'use strict';
window.LifeConfig = {
  attributes: ['长寿','外表','健康','精力','智力','学识','创造','审美','性格','意志','情绪','适应','技能','表达','社交','财富','人脉','学历'],
  initialTalent: 20,
  lifespan: { mean: 75, logSigma: 0.13, min: 35, max: 115,
    effects: { '长寿': 0.08, '健康': 0.06, '情绪': 0.035 },
    // Changes are relative to the starting reference level 30.
    reference: 30
  },
  interaction: { gainScale: 5, scoreScale: 12, failureMultiplier: -0.65,
    strengthScale: 18, scoreRankWeight: 0.32, gainRankWeight: 0.12,
    probabilityFloor: 0.12, probabilityCeiling: 0.88 },
  strongPairs: [
    ['长寿','健康','生理韧性'], ['外表','社交','第一印象'],
    ['精力','意志','持续投入'], ['智力','学识','认知资本'],
    ['创造','审美','创意表达'], ['性格','情绪','情绪调节'],
    ['适应','技能','技能迁移'], ['表达','人脉','社会资本'],
    ['财富','学历','教育资源']
  ],
  seed: 42
};
