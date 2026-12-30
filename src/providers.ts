// Public catalogue only. The transport never reads a URL from a benefit.
import { z } from 'zod';
export const checked = '2026-12-30';
export const labels = {
  student_credit: '学生抵扣金',
  new_user_quota: '新人额度',
  free_model: '指定模型免费',
  product_only: '仅限厂商产品',
  paid: '按量付费',
  unverified: '尚未核实',
};
export type Benefit = {
  type: keyof typeof labels;
  eligibility: string;
  description: string;
  source: string;
  claim?: string;
  credit?: { yuan: number; terms: string };
  model?: string;
  validUntil?: string;
  duration?: 'current' | 'limited' | 'permanent';
  verified: boolean;
};
export interface Provider {
  id: string;
  name: string;
  base: string;
  models: string[];
  registration: string;
  identity?: string;
  student?: string;
  apiKey: string;
  billing: string;
  spendingControl?: string;
  guide: string;
  warning: string;
  steps: [string, string];
  benefits: Benefit[];
}
const ali = 'https://help.aliyun.com/zh/model-studio/';
const bj = 'https://bailian.console.aliyun.com/cn-beijing/';
const sf = 'https://cloud.siliconflow.cn/';
const glm = 'https://bigmodel.cn/';
const tx = 'https://console.cloud.tencent.com/tokenhub/';
const ark = 'https://ark.volcengine.com/region:cn-beijing/';
const deep = 'https://platform.deepseek.com/';
const jd = 'https://docs.jdcloud.com/cn/joymaas/';
const unconfirmed = (description: string, source: string): Benefit => ({
  type: 'unverified',
  verified: false,
  eligibility: '学生权益待核实',
  description,
  source,
});
export const catalog: Provider[] = [
  {
    id: 'bailian',
    name: '阿里云百炼',
    base: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    models: ['qwen-plus', 'qwen-flash'],
    registration: 'https://bailian.console.aliyun.com/',
    identity: 'https://myaccount.console.aliyun.com/overview',
    student: 'https://myaccount.console.aliyun.com/overview?student=open',
    apiKey: bj + 'model/settings/api-key',
    spendingControl: bj + 'costing-balance/free-quota',
    billing: 'https://billing-cost.console.aliyun.com/finance/expense-report/expense-detail-by-instance',
    guide: ali + 'get-api-key',
    warning:
      '北京地域按量计费。请在电脑上先核对所选模型的额度和用完即停开关。学生抵扣金不能代替停费设置。',
    steps: [
      '完成个人实名，开通百炼，选择华北 2（北京）。',
      '在北京地域创建 API Key，立即复制完整密钥，只展示一次。',
    ],
    benefits: [
      {
        type: 'student_credit',
        credit: {
          yuan: 300,
          terms:
            '领取后一年内有效，可抵部分模型调用费。三方直供、已享折扣等费用不适用。请先确认抵扣范围和余额，超出部分可能扣费。',
        },
        verified: true,
        validUntil: '2027-03-31',
        eligibility: '中国高校学生，需实名及学生验证，每日名额有限',
        description:
          '云工开物 300 元抵扣金，领取后一年内有效。仅部分后付费推理商品适用，三方直供及指定商品等除外。先核对商品名称和抵扣范围。',
        claim: 'https://university.aliyun.com/',
        source: ali + 'introduction-to-yungongkaiwu',
      },
      {
        type: 'new_user_quota',
        verified: true,
        eligibility: '首次开通百炼，限北京地域符合条件的模型',
        description:
          '开通后自动发放，按模型计算，通常有效 90 天，起算按开通、模型发布或申请通过中较晚的日期。先核对余量，再开启用完即停并确认生效。',
        claim: bj + 'costing-balance/free-quota',
        source: ali + 'new-free-quota',
      },
    ],
  },
  {
    id: 'zhipu',
    name: '智谱 AI',
    base: 'https://open.bigmodel.cn/api/paas/v4',
    models: ['glm-4.7-flash', 'glm-5.3-flash'],
    registration: glm + 'console/overview',
    identity: glm + 'usercenter/settings/account',
    apiKey: glm + 'usercenter/proj-mgmt/apikeys',
    billing: glm + 'finance/overview',
    guide: 'https://docs.bigmodel.cn/cn/guide/start/quick-start',
    warning: 'Flash 名称相似，部分型号收费。请逐字核对型号和价格。',
    steps: [
      '登录智谱开放平台，按账号提示完成身份验证。',
      '在个人中心创建「模型标准 API」密钥，个人或团队套餐密钥不通用。',
    ],
    benefits: [
      {
        type: 'free_model',
        duration: 'current',
        model: 'glm-4.7-flash',
        verified: true,
        eligibility: '无需学生身份，使用标准 API',
        description: '价格页常见问题列明该文本型号输入和输出免费。无需领券，限流及开放范围以账号为准。',
        source: glm + 'pricing',
      },
      unconfirmed(
        '没有核实到学生专属通用推理额度。用户等级和套餐权益另计。',
        'https://docs.bigmodel.cn/cn/guide/platform/equity-explain',
      ),
    ],
  },
  {
    id: 'silicon',
    name: '硅基流动',
    base: 'https://api.siliconflow.cn/v1',
    models: ['THUDM/GLM-Z1-9B-0414', 'deepseek-ai/DeepSeek-R1-0528-Qwen3-8B'],
    registration: sf,
    identity: sf + 'account/authentication',
    apiKey: sf + 'account/ak',
    billing: sf + 'expensebill',
    guide: 'https://docs.siliconflow.cn/docs/userguide/quickstart',
    warning: '请核对完整型号，不要选 Pro 收费版。免费模型可能限流。请使用新版密钥。',
    steps: [
      '登录硅基流动，在用户中心完成个人实名以使用全部免费模型。',
      '进入 API 密钥，创建并复制新密钥。',
    ],
    benefits: [
      {
        type: 'free_model',
        duration: 'current',
        verified: true,
        model: 'THUDM/GLM-Z1-9B-0414',
        eligibility: '无需学生身份，建议先实名',
        description: '模型详情中输入、输出均标为免费，无需领券。',
        source: 'https://www.siliconflow.cn/models/THUDM%2FGLM-Z1-9B-0414',
      },
      {
        type: 'free_model',
        duration: 'current',
        verified: true,
        model: 'deepseek-ai/DeepSeek-R1-0528-Qwen3-8B',
        eligibility: '无需学生身份，建议先实名',
        description: '选择这个完整型号，模型详情标明输入、输出免费。',
        source: 'https://www.siliconflow.cn/models/deepseek-ai%2FDeepSeek-R1-0528-Qwen3-8B',
      },
      unconfirmed(
        '未核实学生专属额度和普遍适用的新人赠金期限。',
        'https://api-docs.siliconflow.cn/docs/userguide/faqs/rate-limit-and-upgradation',
      ),
    ],
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    base: 'https://api.deepseek.com',
    models: ['deepseek-flash', 'deepseek-v4-pro'],
    registration: deep + 'sign_in',
    apiKey: deep + 'api_keys',
    billing: deep + 'usage',
    guide: 'https://api-docs.deepseek.com/zh-cn/',
    warning: '开放平台按量收费。网页版账号能聊天并不代表有调用余额。',
    steps: ['登录开放平台，按账号提示完成验证。', '在 API keys 页面创建新密钥并复制。'],
    benefits: [
      {
        type: 'paid',
        verified: true,
        eligibility: '开放平台账号',
        description: '先核对价格和余额。无需学生认证，不提供已核实免费方案。',
        source: 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing/',
      },
    ],
  },
  {
    id: 'ark',
    name: '火山方舟',
    base: '',
    models: [],
    registration: 'https://console.volcengine.com/',
    apiKey: ark + 'apikey',
    billing: ark + 'openManagement',
    spendingControl: ark + 'openManagement',
    guide: 'https://docs.volcengine.com/docs/ark/quick-start-beginner?lang=zh',
    warning: '关闭安心体验后可能无法再开启，超额会扣费。未确认高校专享通用额度。',
    steps: ['按提示实名，先核对是否可启用安心体验。', '在北京地域的 API Key 管理页创建并复制密钥。'],
    benefits: [
      {
        type: 'new_user_quota',
        verified: true,
        eligibility: '符合条件且从未开通过模型服务的新账号',
        description:
          '限指定在线推理。安心体验模式提供 50 万用量单位，用完暂停。各模型额度与到期日看开通管理，不含插件、批量和缓存存储。',
        claim: ark + 'openManagement',
        source: 'https://docs.volcengine.com/docs/ark/free-tokens-only-mode?lang=zh',
      },
      unconfirmed(
        '未核实高校专享通用推理权益。编程套餐另计。',
        'https://docs.volcengine.com/docs/ark/activation-management?lang=zh',
      ),
    ],
  },
  {
    id: 'tokenhub',
    name: '腾讯云 TokenHub',
    base: '',
    models: [],
    registration: 'https://console.cloud.tencent.com/tokenhub',
    apiKey: tx + 'apikey',
    billing: tx + 'inference',
    spendingControl: tx + 'inference',
    guide: 'https://cloud.tencent.com/document/product/1823/131382',
    warning: '如只想试用，请勿启用后付费。',
    steps: ['按提示完成实名，开通 TokenHub。', '在 TokenHub 的 API Key 管理创建密钥。'],
    benefits: [
      {
        type: 'new_user_quota',
        verified: true,
        validUntil: '2026-12-31',
        eligibility: '新用户主账号，每个模型限一次',
        description:
          '在模型广场的新用户福利中勾选模型领取。文档列明语言模型每款 100 万用量单位，领取起一年有效，未开后付费时用完停止。',
        claim: tx + 'models',
        source: 'https://cloud.tencent.com/document/product/1823/130053',
      },
      unconfirmed('校园云开发和服务器优惠不能证明可抵推理费。', 'https://cloud.tencent.com/act/campus'),
    ],
  },
  {
    id: 'huawei',
    name: '华为云 MaaS',
    base: '',
    models: [],
    registration: 'https://console.huaweicloud.com/maas/',
    apiKey: 'https://console.huaweicloud.com/maas/',
    billing: 'https://account.huaweicloud.com/',
    guide: 'https://support.huaweicloud.com/qs-maas/qs-maas-0001.html',
    warning: '单独核对 MaaS 模型费用。',
    steps: [
      '完成华为云实名，确认账号正常并核对模型权限。',
      '在 MaaS 控制台打开 API Key 管理，创建并复制。',
    ],
    benefits: [
      {
        type: 'product_only',
        verified: true,
        eligibility: '码道学生认证',
        description: '所查活动是码道代码智能体积分，未核实可抵 MaaS 推理。',
        source: 'https://support.huaweicloud.com/offers-codeartsagent/codeartsagent_offers_0003.html',
        validUntil: '2026-12-30',
      },
    ],
  },
  {
    id: 'baidu',
    name: '百度智能云千帆',
    base: '',
    models: [],
    registration: 'https://cloud.baidu.com/product/qianfan.html',
    identity: 'https://console.bce.baidu.com/qualify/#/qualify/index?isActivated=1',
    apiKey: 'https://console.bce.baidu.com/iam/#/iam/apikey/list',
    billing: 'https://cloud.baidu.com/doc/Finance/s/Yjwvyt6i7',
    guide: 'https://cloud.baidu.com/doc/qianfan/index.html',
    warning: '优惠套餐可能转为按量付费。',
    steps: ['按控制台要求完成实名和服务开通。', '按千帆文档检查 API Key 的资源权限。'],
    benefits: [
      {
        ...unconfirmed(
          '启航校园计划面向 18 至 26 岁通过学生实名的在校大学生。未证实可领千帆通用模型代金券。',
          'https://cloud.baidu.com/campaign/campus/index.html',
        ),
        validUntil: '2026-12-31',
      },
    ],
  },
  {
    id: 'jd',
    name: '京东云 JoyMaaS',
    base: '',
    models: [],
    registration: 'https://joymaas.jdcloud.com/models',
    apiKey: jd + 'API-Key',
    billing: jd + 'price',
    guide: jd + 'Chat%20API',
    warning: '先查模型权限和计费规则。',
    steps: [
      '按 JoyMaaS 控制台要求验证账号。',
      '按官方 API-Key 指南在服务控制台获取密钥并核对模型权限。',
    ],
    benefits: [unconfirmed('未核实到大学生认证后可领通用模型调用额度。', jd + 'product')],
  },
];
export const available = catalog.filter((p) => p.base);
export function identify(base?: string) {
  return available.find((p) => p.base === base?.replace(/\/+$/, ''));
}
// Dates are inclusive in mainland China. A stale audit is not a vendor expiry date.
export function chinaDate(now = Date.now()) {
  return new Date(now + 8 * 3600000).toISOString().slice(0, 10);
}
export function status(b: Benefit, today = chinaDate()) {
  if (b.validUntil && today > b.validUntil) return '已过期';
  if (!b.verified || b.type === 'unverified' || today < checked || today > reviewBy) return '待复核';
  if (b.type === 'free_model') {
    if (b.duration === 'limited') return b.validUntil ? '限时免费' : '待复核';
    if (b.duration === 'permanent') return '官方承诺永久免费';
    return '当前标价免费';
  }
  return labels[b.type];
}
export const reviewBy = '2027-01-29';
export function eligible(b: Benefit, today = chinaDate()) {
  return (
    !['已过期', '待复核'].includes(status(b, today)) &&
    ['free_model', 'new_user_quota', 'student_credit'].includes(b.type)
  );
}
export function price(p: Provider | undefined, model: string, today = chinaDate()) {
  return p?.benefits.some((b) => b.type === 'free_model' && b.model === model && eligible(b, today))
    ? '官方标价免费'
    : '可能收费';
}
// Optional future withdrawal feed can only suppress an existing entry, never
// supply links, endpoint addresses, keys, prices or new privileges.
export const withdrawals = z.strictObject({
  version: z.literal(1),
  disabled: z.array(
    z.enum(['bailian', 'zhipu', 'silicon', 'deepseek', 'ark', 'tokenhub', 'huawei', 'baidu', 'jd']),
  ),
});
export function readCatalog(update: unknown = { version: 1, disabled: [] }) {
  const { disabled } = withdrawals.parse(update);
  return catalog.filter((p) => !disabled.some((id) => id === p.id));
}

export function tutorial(p: Provider, b: Benefit, active: boolean) {
  return [
    ['注册或登录', '用自己的账号打开' + p.name + '，不要向他人索取密钥。', p.registration],
    ['核对身份', p.steps[0], p.identity || p.guide],
    !active
      ? ['学生优惠', '未核实可用学生抵扣，不要为此提交学生资料。', '']
      : [
          b.type === 'student_credit' ? '验证学生身份' : '无需学生验证',
          b.type === 'student_credit'
            ? '在账号中心选择学生验证，按提示用支付宝核对学籍。学生身份验证有效期 30 天。'
            : '这项权益不要求学生认证，直接核对下一步。',
          b.type === 'student_credit' ? p.student : '',
        ],
    !active
      ? ['检查价格', '未核实优惠，先检查收费规则，再决定是否继续。', p.billing]
      : [
          b.type === 'free_model' ? '核对免费型号' : '查看或领取权益',
          b.type === 'student_credit'
            ? '进入「我是学生」，申请高校学生通用权益。领取后核对抵扣范围。'
            : b.model || b.eligibility,
          b.claim || b.source,
        ],
    ['创建 API Key', p.steps[1], p.apiKey],
    ['返回小城 Study', '切回本页，不要把密钥贴到聊天框。', ''],
    [
      '粘贴并测试',
      p.base
        ? '在下方配置页填写密钥，检查型号与费用，再测试一次。'
        : '此服务暂未内置。仅在官方确认支持兼容接口后，用高级设置填写对应地址、型号和密钥。',
      p.guide,
    ],
    ['开始学习', '连接成功后，选择学科，确认学习范围或切换到快速答疑。', ''],
  ];
}
