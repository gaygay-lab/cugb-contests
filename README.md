# 北地赛历 · 2027

[打开竞赛日历](https://gaygay-lab.github.io/cugb-contests/) · [自动采集记录](https://github.com/gaygay-lab/cugb-contests/actions) · [下载 Excel](./calendar.xlsx)

中国地质大学（北京）学生自制的 2027 竞赛准备工具。按北京时间展示报名、交件、校选和正式比赛。收藏、个人日程和参赛进度仅保存在当前浏览器。请以学校和主办方最新公告为准。

## 2027 版的范围

- `year.json` 中有 15 个已公布赛道或赛程，其中 2 个有明确的地大校赛安排。全国安排和学校内部报名分开核对。多赛道分行便于分别查看费用和节点，合计数不代表独立比赛数量。
- 37 个校内关注方向单独列为待通知。只给备赛方向和建议查看月份，不把旧届日期、人数、费用当作本届要求。
- 三个快捷筛选分别展示游戏与 AI、英语表达和编程。月份图中已公布项目按首个截止或赛期归类，待通知项目按建议关注月份归类。Excel 全年规划按建议开始关注的月份汇总。
- 个人日程会和已知比赛场次比对。日历导出只包含日期明确的节点，导入后不会自动同步改期。百度 S5 的 1 月 23 日为“此前投稿”的边界，日历设置提前 8 天提醒。

## 自动更新

GitHub Actions 计划每 6 小时检查[学生专区](https://jwc.cugb.edu.cn/xszq/)和[学科竞赛](https://jwc.cugb.edu.cn/sjcx/xkjs/)。定时任务可能排队，页面顶部显示最近一次成功采集的时间。上游异常时保留上次有效数据。手动检查可在 Actions 中运行 Check notices and publish。

`sync.py` 从两个公开栏目增量读取比赛标题和正文线索，写入 `feed.json`。网站只展示与 2027 相关的通知。能明确匹配的校内关注方向附上新公告，由用户核对。新通知按待核展示，变更和公示可在最新通知中查看。主办方补充赛程来自人工核对。图片、附件、内网群消息、院系单独发布和原页面同日修改可能遗漏。新版 Excel 是静态整理版，页面 CSV 包含新收录信息。

## 本地预览和测试

使用 Python 3.12 与 Node.js 22，在项目目录运行以下命令。

```sh
python -m pip install -r requirements.txt
python -m unittest
node test_year.cjs
python sync.py
python -m http.server 8000 --bind 127.0.0.1
```

打开 http://127.0.0.1:8000/ 。运行 `node test_year.cjs calendar.ics` 可导出全年明确日期。

原创程序采用 MIT 许可证。学校及主办方的通知和附件由各自权利人享有权利。
