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
    ATTACK_RANGE: 4.0,      // 扩大判定范围增加命中率
    ATTACK_DAMAGE: 18,      // 小幅下调基础伤害，配合连击系统
    ATTACK_COOLDOWN: 0.5,   // 略微加快攻击频率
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
    ENERGY_GAIN_ATTACK: 25,      // 攻击命中获得能量（提升）
    ENERGY_GAIN_SPEED: 4,        // 每秒高速骑行获得（提升）
    ENERGY_GAIN_DRAFT: 10,       // 每秒尾流跟车获得（提升）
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
    ITEM_MAGNET_RANGE: 8,        // 磁铁吸引范围（横向格数）
    ITEM_MAGNET_DURATION: 5,     // 磁铁持续时间（秒）
    ITEM_LIGHTNING_COOLDOWN: 25, // 闪电道具掉落冷却（秒）

    // 油污区域
    OIL_SPILL_DURATION: 4,        // 油污持续时间（秒）
    OIL_SPILL_SLOW: 0.4,         // 油污减速比例（40%速度）
    OIL_SPILL_WIDTH: 1.5,        // 油污横向影响范围

    // 弹簧道具
    SPRING_RANGE: 15,            // 弹簧影响范围（距离）
    SPRING_KNOCKBACK_LATERAL: 2.5, // 弹簧横向击退力度
    SPRING_SLOW_DURATION: 2.0,   // 弹簧减速持续时间（秒）
    SPRING_SPEED_MULT: 0.1,      // 弹簧减速后速度比例

    // 路面陷阱
    TRAP_COUNT: 8,               // 陷阱数量

    // 路面特殊区域
    BOOST_PAD_COUNT: 15,         // 加速带数量（增加分布密度）
    RAMP_COUNT: 6,               // 跳台数量
    PUDDLE_COUNT: 8,             // 水坑数量
    ROCK_COUNT: 4,               // 滚石数量
    HEALTH_PICKUP_COUNT: 8,      // 血包数量
    ENERGY_ORB_COUNT: 12,        // 能量球数量

    // 重击系统
    HEAVY_ATTACK_CHARGE: 0.8,    // 蓄力时间缩短至0.8秒
    HEAVY_ATTACK_DAMAGE: 40,     // 重击伤害下调，避免秒杀
    HEAVY_ATTACK_KNOCKBACK: 0.5, // 略微增强击退效果

    // 漂移系统
    DRIFT_MIN_SPEED: 30,         // 漂移最低速度
    DRIFT_BOOST: 1.3,            // 漂移结束加速倍率
    DRIFT_BOOST_DURATION: 1.0,   // 漂移加速持续时间
    DRIFT_ENERGY_GAIN: 15,       // 漂移获得能量
    PERFECT_START_BOOST: 1.4,    // 完美起步速度倍率
    PERFECT_START_WINDOW: 0.3,   // 完美起步判定窗口（秒）
    AIR_TRICK_ENERGY: 20,        // 空中特技获得能量

    // 大招系统
    ULTIMATE_COST: 80,           // 大招消耗80%能量，保留20%让玩家有盼头
    ULTIMATE_DURATION: 3.5,      // 略微延长大招持续时间

    // 动态事件
    EVENT_INTERVAL_MIN: 30,      // 最短事件间隔（秒）
    EVENT_INTERVAL_MAX: 60,      // 最长事件间隔（秒）
    EVENT_DURATION: 15,          // 事件持续时间（秒）

    // 比赛
    RACE_DISTANCE: 1800,
    QUICK_RACE_MULT: 0.5,       // 快速模式赛道倍率
    QUICK_PRIZE_MULT: 0.3,      // 快速模式奖金倍率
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
// tiered: true 表示分阶段成就，每达成一个阶段解锁一个
export const ACHIEVEMENTS = [
    { id: 'first_win', name: '初出茅庐', desc: '首次获得第一名', icon: '🏆', condition: 'winFirst' },
    { id: 'win_3', name: '三连冠', desc: '累计获得3次第一名', icon: '👑', condition: 'win3' },
    { id: 'win_5', name: '五连霸', desc: '累计获得5次第一名', icon: '👑', condition: 'win5' },

    // 连击分阶段
    { id: 'combo_5', name: '连击新星', desc: '达成5连击', icon: '🔥', condition: 'combo5', tier: 1, tierMax: 3, tiered: true },
    { id: 'combo_10', name: '连击大师', desc: '达成10连击', icon: '🔥', condition: 'combo10', tier: 2 },
    { id: 'combo_20', name: '连击王者', desc: '达成20连击', icon: '🔥', condition: 'combo20', tier: 3 },

    { id: 'no_hit', name: '完美骑行', desc: '比赛中不被击中完赛', icon: '🛡️', condition: 'noHit' },
    { id: 'speed_demon', name: '速度恶魔', desc: '达到最高速度的140%', icon: '💨', condition: 'maxSpeed' },
    { id: 'speed_freak', name: '极速狂魔', desc: '达到最高速度的160%', icon: '💨', condition: 'maxSpeed160' },
    { id: 'drift_king', name: '漂移之王', desc: '单次漂移超过3秒', icon: '🌀', condition: 'longDrift' },
    { id: 'drift_master', name: '漂移大师', desc: '单次漂移超过5秒', icon: '🌀', condition: 'longDrift5' },
    { id: 'ultimate_ko', name: '大招制裁', desc: '用大招击倒2个以上对手', icon: '⭐', condition: 'ultKO' },
    { id: 'ultimate_god', name: '大招之神', desc: '用大招击倒4个以上对手', icon: '⭐', condition: 'ultKO4' },
    { id: 'all_items', name: '道具收集者', desc: '单局使用4种不同道具', icon: '📦', condition: 'allItems' },
    { id: 'air_trick', name: '自由飞翔', desc: '完成空中特技', icon: '🚀', condition: 'airTrick' },

    // 累计成就
    { id: 'total_ko_10', name: '初露锋芒', desc: '累计击倒10个对手', icon: '💪', condition: 'totalKO10' },
    { id: 'total_ko_50', name: '格斗专家', desc: '累计击倒50个对手', icon: '💪', condition: 'totalKO50' },
    { id: 'total_ko_100', name: '格斗之王', desc: '累计击倒100个对手', icon: '💪', condition: 'totalKO100' },
    { id: 'total_drift_10', name: '漂移新手', desc: '累计漂移10次', icon: '🌀', condition: 'totalDrift10' },
    { id: 'total_drift_30', name: '漂移达人', desc: '累计漂移30次', icon: '🌀', condition: 'totalDrift30' },
    { id: 'total_drift_100', name: '漂移传奇', desc: '累计漂移100次', icon: '🌀', condition: 'totalDrift100' },
    { id: 'play_10', name: '常胜将军', desc: '累计参加10场比赛', icon: '🎮', condition: 'play10' },
    { id: 'play_50', name: '身经百战', desc: '累计参加50场比赛', icon: '🎮', condition: 'play50' },
];
