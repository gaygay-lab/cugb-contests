"""离线回归测试。例子为合成文本，不下载名单，不请求网络。"""
from datetime import datetime
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import sync


NOW = datetime(2026, 12, 21, 11, 0, tzinfo=sync.BEIJING)
STUDENTS, CONTESTS = sync.COLUMNS.values()
TITLE = "关于举办2027年大学生物理学术竞赛的通知"


def source(id_, day="2026-12-18", title=TITLE):
    return {"id": id_, "url": f"{sync.HOST}c/{day}/{id_}.shtml", "published": day, "title": title}


def index(*rows, more=False):
    items = "".join(
        f'<li><a href="{r["url"]}"><div class="list_con_main">{r["title"]}</div>'
        f'<div class="list_con_time">{r["published"]}</div></a></li>' for r in rows
    )
    nav = '<div id="listpage"><a href="index_2.shtml">下一页</a></div>' if more else ""
    return f'<ul class="list_content">{items}</ul>{nav}'


def detail(*lines):
    return '<div class="detail_content_box">' + "".join(f"<p>{s}</p>" for s in lines) + "</div>"


OLD = source("100000", "2026-12-17", "大学生学科竞赛获奖名单（更新中）")
NEW = source("100001")
BODY = detail(
    "面向全校全日制本科生。",
    "比赛内容为物理问题答辩。每队不超过3人。",
    "报名费为30元/队。<strong>报名截止时间：</strong>2027年1 月4日中午1 2：00前。",
    "2027年1月18日，举行复赛。",
    "联系人：何老师，电话13000000000，请加入报名群。",
    "邮箱test@example.invalid，题目自选，报名费100元。",
    "<table><tr><td>参赛作品：个人名单及编号</td></tr></table>",
    "答辩顺序请向老师查询，010-12345678。",
    "题目请扫描二维码，群号：987654。",
)


class Extraction(unittest.TestCase):
    def test_index_and_types(self):
        self.assertEqual(sync.read_index(index(NEW)), ([NEW], False))
        for k, titles in {
            "报名": [TITLE, "米兰设计周优秀作品展报名通知", "关于举办大学生程序设计天梯赛的通知",
                   "第31届中国日报社“21世纪杯”全国英语演讲比赛通知"],
            "公示": ["2026年校级学科竞赛获奖名单（更新中）"],
            "变更": ["数学竞赛报名时间变更", "物理竞赛考场安排"],
            "其他": ["大学生数学建模竞赛培训通知"],
            None: ["期末考试通知", "关于本科创新实验班选拔报名的通知",
                   "大学生程序设计竞赛队招新", "青年教师教学竞赛报名"],
        }.items():
            for title in titles:
                self.assertEqual(sync.classify(title), k, title)

    def test_summary_and_contacts(self):
        item = sync.summarize(NEW, "报名", lambda _: BODY)
        self.assertEqual(item["deadline"], "2027-01-04 12:00")
        for field, phrase in [("fee", "30元/队"), ("team", "3人"), ("content", "物理问题"),
                              ("rules", "本科生"), ("schedule", "1月18日")]:
            self.assertIn(phrase, item[field])
        self.assertNotRegex(json.dumps(item, ensure_ascii=False),
                            r"老师|1300000|12345678|987654|100元|名单|@|邮箱|二维码")

    def test_deadlines_are_conservative(self):
        cases = [
            (["报名截止日期至2027年3月13日"], "2027-03-13"),
            (["报名时间:即日起至2027年3月13日下午3点"], "2027-03-13 15:00"),
            (["报名时间:2027年2月1日至2027年3月1日24点"], "2027-03-02 00:00"),
            (["报名及提交作品截止时间:2027年3月31日23:59:59"], "2027-03-31 23:59"),
            (["报名截止时间:2027年1月4日中午12:00"], "2027-01-04 12:00"),
            (["报名截止日期:2027年1月4日(星期一)16:00"], "2027-01-04 16:00"),
            (["2027年1月15日24点,网络报名截止", "2027年1月31日24点,材料上传截止"], "2027-01-16 00:00"),
            (["报名截止时间", "2027-02-15"], "2027-02-15"),
            (["报名截止时间2027年2月29日"], ""),
            (["校赛报名截止时间2027年1月1日25:60"], ""),
            (["报名截止3月1日", "作品提交截止2027年3月3日"], ""),
            (["报名时间:2027年1月1日开始"], ""),
            (["报名费缴纳截止时间:2027年4月11日"], ""),
            (["报名截止日期:2027年1月1日(暂定)"], ""),
            (["报名截止时间:2027年2月1日", "报名截止时间:2027年3月1日"], ""),
            (["分两项独立子竞赛", "2027年1月15日24点,网络报名截止", "2027年1月31日24点,论文截止"], ""),
            (["报名截止日期", "网上初赛报名截止日期至2027年3月13日"], "2027-03-13"),
        ]
        for lines, expected in cases:
            self.assertEqual(sync.deadline(lines), expected, lines)

    def test_no_body_no_false_fees(self):
        item = sync.summarize(NEW, "报名", lambda _: detail('<img src="notice.png">'))
        self.assertEqual(item["fee"], "待核")
        self.assertEqual(item["deadline"], "")
        self.assertRaises(ValueError, sync.summarize, NEW, "报名", lambda _: "<html>failed</html>")

    def test_stale_date_does_not_become_a_new_deadline(self):
        old_date = detail("报名截止日期:2025年6月21日晚8点。")
        self.assertEqual(sync.summarize(NEW, "报名", lambda _: old_date)["deadline"], "")


class Incremental(unittest.TestCase):
    def setUp(self):
        self.files = TemporaryDirectory()
        self.addCleanup(self.files.cleanup)
        self.folder = Path(self.files.name)
        (self.folder / "year.json").write_text(json.dumps({"events": [OLD]}), "utf-8")
        self.feed = self.folder / "feed.json"
        self.pages = {
            STUDENTS: index(NEW, more=True),
            STUDENTS + "index_2.shtml": index(OLD, more=True),
            CONTESTS: index(source("100002"), OLD),
            NEW["url"]: BODY,
        }

    def refresh(self):
        return sync.update(self.folder, self.pages.__getitem__, NOW)

    def test_initial_duplicate_then_stable(self):
        result = self.refresh()
        self.assertEqual([x["id"] for x in result["items"]], ["100001"])
        self.assertEqual(result["checkedAt"], "2026-12-21T11:00:00+08:00")
        del self.pages[NEW["url"]]
        self.assertEqual(self.refresh(), result)

    def test_republished_id_and_awards_without_personal_details(self):
        self.refresh()
        award = source(OLD["id"], "2026-12-20", OLD["title"])
        changed = source(NEW["id"], "2026-12-19")
        self.pages[STUDENTS] = index(award, changed)
        self.pages[changed["url"]] = detail("报名截止日期:2027年1月6日。")
        self.pages[CONTESTS] = index(changed)
        items = self.refresh()["items"]
        self.assertEqual([x["kind"] for x in items], ["公示", "变更"])
        self.assertEqual(items[0]["deadline"], "")
        self.assertEqual(items[1]["deadline"], "2027-01-06")
        self.assertEqual(items[1]["url"], changed["url"])

    def test_new_date_for_id_in_history_referenced_by_more(self):
        prior = source(NEW["id"], "2026-12-01")
        original = dict(OLD, more=[{"url": prior["url"]}])
        (self.folder / "year.json").write_text(json.dumps({"events": [original]}), "utf-8")
        self.assertEqual(self.refresh()["items"][0]["kind"], "变更")

    def test_failure_does_not_replace_feed(self):
        self.refresh()
        saved = self.feed.read_bytes()
        for bad in ("<html>error</html>", index(OLD), index(dict(NEW, url="https://example.org/"))):
            self.pages[CONTESTS] = bad
            with self.assertRaises(ValueError):
                self.refresh()
            self.assertEqual(saved, self.feed.read_bytes())

    def test_history_survives_non_competition_days(self):
        first = self.refresh()
        other = source("100005", "2026-12-20", "学校评教系统使用说明")
        self.pages[STUDENTS] = self.pages[CONTESTS] = index(other)
        self.assertEqual(first["items"], self.refresh()["items"])

    def test_exclude_contact_and_individual_award_titles(self):
        self.pages[STUDENTS] = self.pages[CONTESTS] = index(
            source("100003", title="关于某同学在大学生物理竞赛获奖的公示"),
            source("100004", title="大学生某竞赛通知，加入QQ群1234567"),
        )
        self.assertEqual([], self.refresh()["items"])


if __name__ == "__main__":
    unittest.main()
