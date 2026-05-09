# NJFU 党课速通

油猴脚本，夸克 / Chrome 通用，自动播放南京林业大学党校培训视频 + AI 答题。

## 安装

1. 浏览器装 **Tampermonkey**（夸克应用商店搜"油猴"）
2. 新建脚本 → 粘贴 `njfu_helper.user.js` 全部内容
3. 修改脚本顶部的登录账密和 DeepSeek API Key：

```javascript
user.value = '你的学号';
pwd.value = '你的密码';

const LLM_KEY = '你的DeepSeek_API_Key';  // 答题用，可选
```

4. 保存，访问 `https://dxpx.njfu.edu.cn/jjfz/lesson` 即可自动运行

## 功能

| 页面 | 自动操作 |
|---|---|
| 登录页 | 自动填账密登录 |
| 课程列表 | 识别未完成课程 → 自动进入学习 |
| 课程详情 | 自动切换必修 → 进入视频 |
| 播放页 | 处理续播 / 暂停弹窗 → 播完自动下一个 |
| 考试页 | 逐题调 DeepSeek → 自动作答交卷（需手动进入） |

## 配置

脚本顶部几个常量可修改：

- `YOUR_USERNAME` / `YOUR_PASSWORD` — NJFU 登录账密
- `LLM_KEY` — DeepSeek API Key，不填则跳过答题
- `llmModel` — 模型名，默认 `deepseek-chat`

## 注意

- 视频播放速度由服务器端控制，无法倍速
- 每 5 分钟会弹窗暂停，脚本自动处理
- 考试需手动点"开始自测"进入，进入后全自动

## 来源

基于 [uestc_dxpx_auto_play](https://github.com/D4wnnn/uestc_dxpx_auto_play) 的思路，针对 NJFU 平台完整适配。
