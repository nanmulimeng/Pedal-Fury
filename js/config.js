// 游戏配置常量
export const CONFIG = {
    // 道路
    ROAD_WIDTH: 10,
    ROAD_LENGTH: 2000,
    ROAD_SEGMENTS: 400,
    SHOULDER_WIDTH: 2,

    // 玩家（自行车速度范围）
    MAX_SPEED: 60,
    ACCELERATION: 18,
    BRAKING: 35,
    FRICTION: 6,
    STEERING_SPEED: 10,

    // 对手
    OPPONENT_COUNT: 5,
    OPPONENT_MIN_SPEED: 25,
    OPPONENT_MAX_SPEED: 55,

    // 战斗
    ATTACK_RANGE: 3.0,
    ATTACK_DAMAGE: 20,
    ATTACK_COOLDOWN: 0.6,
    MAX_HEALTH: 100,
    KNOCKBACK_FORCE: 3,

    // 摄像机
    CAMERA_HEIGHT: 3.0,
    CAMERA_DISTANCE: 6,
    CAMERA_LOOK_AHEAD: 8,

    // 物理
    CRASH_RECOVERY_TIME: 2.5,
    CRASH_SPEED_LOSS: 0.2,

    // 障碍物
    TRAFFIC_COUNT: 10,
    TREE_COUNT: 200,

    // 冲刺能量
    MAX_ENERGY: 100,
    ENERGY_GAIN_ATTACK: 20,      // 攻击命中获得能量
    ENERGY_GAIN_SPEED: 3,        // 每秒高速骑行获得
    ENERGY_GAIN_DRAFT: 8,        // 每秒尾流跟车获得
    BOOST_SPEED_MULT: 1.5,       // 冲刺速度倍率
    BOOST_DURATION: 2.0,         // 冲刺持续时间
    BOOST_COST: 50,              // 冲刺消耗能量

    // 尾流跟车
    DRAFT_DISTANCE: 15,          // 尾流触发最大距离
    DRAFT_LATERAL: 0.3,          // 横向对齐阈值
    DRAFT_SPEED_BONUS: 1.05,     // 跟车速度加成

    // 道具
    ITEM_BOX_COUNT: 15,          // 道具箱数量
    ITEM_RESPAWN_TIME: 10,       // 道具箱重生时间

    // 路面陷阱
    TRAP_COUNT: 8,               // 陷阱数量

    // 路面特殊区域
    BOOST_PAD_COUNT: 10,         // 加速带数量
    RAMP_COUNT: 6,               // 跳台数量
    PUDDLE_COUNT: 8,             // 水坑数量
    ROCK_COUNT: 4,               // 滚石数量
    HEALTH_PICKUP_COUNT: 8,      // 血包数量
    ENERGY_ORB_COUNT: 12,        // 能量球数量

    // 重击系统
    HEAVY_ATTACK_CHARGE: 1.0,    // 蓄力时间（秒）
    HEAVY_ATTACK_DAMAGE: 50,     // 重击伤害
    HEAVY_ATTACK_KNOCKBACK: 0.4, // 重击击退距离

    // 漂移系统
    DRIFT_MIN_SPEED: 30,         // 漂移最低速度
    DRIFT_BOOST: 1.3,            // 漂移结束加速倍率
    DRIFT_BOOST_DURATION: 1.0,   // 漂移加速持续时间
    DRIFT_ENERGY_GAIN: 15,       // 漂移获得能量
    PERFECT_START_BOOST: 1.4,    // 完美起步速度倍率
    PERFECT_START_WINDOW: 0.3,   // 完美起步判定窗口（秒）
    AIR_TRICK_ENERGY: 20,        // 空中特技获得能量

    // 大招系统
    ULTIMATE_COST: 100,          // 大招消耗全部能量
    ULTIMATE_DURATION: 3.0,      // 大招持续时间

    // 动态事件
    EVENT_INTERVAL_MIN: 30,      // 最短事件间隔（秒）
    EVENT_INTERVAL_MAX: 60,      // 最长事件间隔（秒）
    EVENT_DURATION: 15,          // 事件持续时间（秒）

    // 比赛
    RACE_DISTANCE: 1800,
    PRIZE_MONEY: [5000, 3000, 2000, 1000, 500, 0],
};

// 角色档案
export const CHARACTERS = [
    {
        id: 'speed',
        name: '闪电侠·小风',
        desc: '速度型 | 冲刺距离+50%',
        color: 0x00ccff,
        icon: '⚡',
        stats: { speed: 5, power: 2, defense: 2, energy: 3 },
        passive: 'boostRange',     // 冲刺距离增加50%
        ultimate: 'lightningDash', // 大招：闪电冲锋
        ultDesc: '瞬间加速到极限，撞飞前方所有对手',
    },
    {
        id: 'power',
        name: '铁拳·大山',
        desc: '力量型 | 重击范围翻倍',
        color: 0xff4444,
        icon: '👊',
        stats: { speed: 2, power: 5, defense: 3, energy: 2 },
        passive: 'heavyRange',     // 重击范围翻倍
        ultimate: 'earthquake',    // 大招：地震冲击
        ultDesc: '震翻周围所有对手并造成大量伤害',
    },
    {
        id: 'balance',
        name: '风行者·小雅',
        desc: '平衡型 | 连击计时延长',
        color: 0x44ff44,
        icon: '🌿',
        stats: { speed: 3, power: 3, defense: 3, energy: 3 },
        passive: 'comboExtend',    // 连击计时器延长
        ultimate: 'healingWind',   // 大招：治愈之风
        ultDesc: '恢复全部生命值并获得短暂无敌',
    },
    {
        id: 'tech',
        name: '魅影·阿修',
        desc: '技巧型 | 漂移加速增强',
        color: 0xff44ff,
        icon: '🔮',
        stats: { speed: 4, power: 3, defense: 2, energy: 4 },
        passive: 'driftMaster',    // 漂移加速效果增强
        ultimate: 'shadowClone',   // 大招：分身突袭
        ultDesc: '分身攻击所有对手，每人受到重击伤害',
    },
];

// 成就定义
export const ACHIEVEMENTS = [
    { id: 'first_win', name: '初出茅庐', desc: '首次获得第一名', icon: '🏆', condition: 'winFirst' },
    { id: 'combo_5', name: '连击大师', desc: '达成5连击', icon: '🔥', condition: 'combo5' },
    { id: 'combo_10', name: '无双乱舞', desc: '达成10连击', icon: '💥', condition: 'combo10' },
    { id: 'no_hit', name: '完美骑行', desc: '比赛中不被击中完赛', icon: '🛡️', condition: 'noHit' },
    { id: 'speed_demon', name: '速度恶魔', desc: '达到最高速度的140%', icon: '💨', condition: 'maxSpeed' },
    { id: 'drift_king', name: '漂移之王', desc: '单次漂移超过3秒', icon: '🌀', condition: 'longDrift' },
    { id: 'ultimate_ko', name: '大招制裁', desc: '用大招击倒2个以上对手', icon: '⭐', condition: 'ultKO' },
    { id: 'all_items', name: '道具收集者', desc: '单局使用4种不同道具', icon: '📦', condition: 'allItems' },
    { id: 'air_trick', name: '自由飞翔', desc: '完成空中特技', icon: '🚀', condition: 'airTrick' },
    { id: 'win_3', name: '三连冠', desc: '累计获得3次第一名', icon: '👑', condition: 'win3' },
];
