"""增量检查北地教务处两个公开栏目。仅发布短线索，人工核对后再纳入主表。"""
from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
import re
import tempfile
import unicodedata
from urllib.parse import urljoin

from bs4 import BeautifulSoup
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

ROOT = Path(__file__).resolve().parent
BEIJING = timezone(timedelta(hours=8))
FIRST_DAY = date(2026, 12, 18)
HOST = "https://jwc.cugb.edu.cn/"
COLUMNS = {"学生专区": HOST + "xszq/", "学科竞赛": HOST + "sjcx/xkjs/"}
ARTICLE = re.compile(r"https://jwc\.cugb\.edu\.cn/c/(\d{4}-\d{2}-\d{2})/(\d+)\.shtml")
PRIVATE = re.compile(
    r"@|https?[:：]|www\.|(?:[a-z0-9-]+\.)+(?:cn|com|org|edu|net)\b|"
    r"电话|手机|号码|联系人?|邮箱|邮件|微信|群|QQ|二维码|学号|姓名|身份证|通讯录|"
    r"名单|账号|密码|口令|邀请码|班号|班级|(?<!指导)老师|同学[（(]|办公[室楼]|"
    r"\d{7,}|(?:\d[-—.()（） ]*){7,}(?![年月日号])|[A-Za-z0-9_]{18,}", re.I
)
COMPETITION = re.compile(
    r"竞赛|大赛|比赛|联赛|挑战赛|选拔赛|锦标赛|决赛|邀请赛|对抗赛|奥林匹克|"
    r"杯|设计周|优秀作品展|作品征集|创新年会|黑客松|比拼|挑战杯|数学建模|"
    r"赛道|赛项|校赛|赛区|赛程|天梯赛|创意赛|设计赛|技能赛|[A-Za-z]赛"
)
EXCLUDE = re.compile(r"教学竞赛|教师教学|教师讲课|教师基本功|教师授课|教师技能|"
                     r"招新|运动会|志愿者招募|评委招募|赛务人员|工作量核算")


def compact(s):
    return re.sub(r"\s+", "", unicodedata.normalize("NFKC", s))


def classify(title):
    s = compact(title)
    if not COMPETITION.search(s) or EXCLUDE.search(s):
        return None
    if re.search(r"获奖|公示|名单|表彰|拟推荐|获奖情况|结果|成绩公布", s):
        return "公示"
    if re.search(r"更改|补充|更正|变更|调整|延期|延长|推迟|提前|暂停|取消|改期|考场|勘误", s):
        return "变更"
    if re.search(r"报名|举办|组织参加|开展|征集|选拔|参赛通知|参赛邀请|作品展|作品推荐|[比竞大]赛通知", s):
        return "报名"
    return "其他"


def read_index(html):
    soup = BeautifulSoup(html, "html.parser")
    rows = []
    for a in soup.select(".list_content a[href]"):
        title, stamp = a.select_one(".list_con_main"), a.select_one(".list_con_time")
        if not title or not stamp:
            raise ValueError("栏目列表结构已变化")
        published = date.fromisoformat(stamp.get_text(strip=True)).isoformat()
        text = " ".join(title.stripped_strings).strip()
        if not text:
            raise ValueError("通知标题为空")
        url = urljoin(HOST, a["href"])
        match = ARTICLE.fullmatch(url)
        if not match:
            if classify(text):
                raise ValueError("竞赛链接格式变化，需要核对来源")
            continue
        rows.append(dict(id=match[2], url=url, title=text, published=published))
    if not rows:
        raise ValueError("未读到有效栏目，保留旧数据")
    more = any(a.get("href") not in (None, "#", "") and "下一页" in a.get_text()
               for a in soup.select("#listpage a"))
    return rows, more


def read_body(html):
    body = BeautifulSoup(html, "html.parser").select_one(".detail_content_box")
    if not body:
        raise ValueError("未读到通知正文")
    if not body.get_text(strip=True) and not body.select_one("img, a[href]"):
        raise ValueError("通知正文为空")
    for tag in body.select("script,style,noscript,iframe,table,a[href],img"):
        tag.decompose()
    for tag in body.select("p,li,div,br,h2,h3,h4"):
        tag.insert_after("\n")
    # 先保留行分隔，合并被网页格式拆开的数字。正文和附件不写入文件。
    return [compact(s) for s in re.split(r"[。；;！？\n]+", body.get_text()) if s.strip()]


DAY = (r"(?P<year>20\d{2})[年./-](?P<month>\d{1,2})[月./-](?P<day>\d{1,2})(?:日|号)?"
       r"(?:\((?:星期|周)[一二三四五六日天]\))?")
CLOCK = (r"(?P<part>上午|下午|晚上|晚|中午|早上|早)?"
         r"(?P<hour>\d{1,2})(?:[:时点](?P<minute>\d{1,2})分?|[时点])")
WHEN = re.compile(DAY + "(?:" + CLOCK + r")?(?!\d)")
SIGNUP = re.compile(r"报名(?:及(?:作品提交|提交作品))?(?:截止(?:时间|日期)?|时间(?:截止)?|期限|截至|至|到)")


def as_deadline(m):
    day = date(int(m["year"]), int(m["month"]), int(m["day"]))
    if m["hour"] is None:
        return day.isoformat()
    hour, minute = int(m["hour"]), int(m["minute"] or "0")
    if m["part"] in ("下午", "晚上", "晚") and hour < 12:
        hour += 12
    if hour == 24 and minute == 0:
        return (day + timedelta(days=1)).isoformat() + " 00:00"
    if hour > 23 or minute > 59:
        raise ValueError("时间无效")
    return f"{day.isoformat()} {hour:02d}:{minute:02d}"


def deadline(lines):
    """只采用年份、日期和报名截止语义都清楚且唯一的原文。"""
    values = set()
    if any(re.search(r"独立子竞赛|分赛道报名|按赛道|各赛道分别", line) for line in lines):
        return ""
    for i, line in enumerate(lines):
        for match in SIGNUP.finditer(line):
            intro = match[0]
            before = line[:match.start()]
            tail = line[match.end():].lstrip(":为是到至")
            if not tail and "截止" in intro and WHEN.search(before):
                previous = WHEN.search(before)
                if not re.fullmatch(r"前?[,，]?(?:网络|网上|线上|校内)?", before[previous.end():]):
                    return ""
                try:
                    values.add(as_deadline(previous))
                except ValueError:
                    return ""
                continue
            if (not tail and i + 1 < len(lines) and
                    re.match(r"(?:20\d\d[年./-]|即日起至)", lines[i+1])):
                tail = lines[i + 1]
            tail = re.split("[,，]", tail, maxsplit=1)[0]
            dates = list(WHEN.finditer(tail))
            if not dates:
                if re.search(r"\d+月\d+|另行|待定|分赛道", tail):
                    return ""
                continue
            last = dates[-1]
            if len(dates) > 1:
                if len(dates) != 2 or not re.fullmatch(
                    r"[至到~～—\-]+", tail[dates[0].end():last.start()]
                ):
                    return ""
            elif not re.fullmatch(r"(?:即日起|自即日起)?(?:至|到|截至|截止到?)?", tail[:last.start()]):
                return ""
            elif not re.search(r"截止|截至|至|到|前", intro + tail):
                return ""
            if re.search(r"至|到|开始|延长|变更|调整|改为|另行|待定|月\d+日|暂定", tail[last.end():]):
                return ""
            try:
                values.add(as_deadline(last))
            except ValueError:
                return ""
    return values.pop() if len(values) == 1 else ""


def snippets(lines, pattern, limit=2):
    parts = []
    for line in lines:
        if PRIVATE.search(WHEN.sub("", line)) or not re.search(pattern, line):
            continue
        part = re.sub(r"^(?:[一二三四五六七八九十\d]+[、.]|\([一二三四五六七八九十\d]+\))", "", line)
        if (len(part) > 86 or part.endswith(":") or
                (len(part) <= 9 and not re.search(r"\d|免|不收|组队|个人|禁止|不得|限报", part))):
            continue
        if part not in parts:
            parts.append(part)
        if len(parts) == limit:
            break
    return "。".join(parts) or "待核"


def summarize(row, kind, fetch):
    item = dict(row, kind=kind, fee="待核", team="待核", content="待核",
                rules="待核", schedule="待核", deadline="")
    if kind == "公示":
        item["content"] = "校方已发布公示或结果，请查看原文。"
        return item
    lines = read_body(fetch(row["url"]))
    due = deadline(lines) if kind in ("报名", "变更") else ""
    if due and due[:10] < row["published"]:
        due = ""
    item.update(
        fee=snippets(lines, r"(?:报名费|参赛费|收费|缴费|免收|免费|费用由).{0,25}"
                            r"(?:元|支付|承担|收取|报销|自理)|免收.{0,6}费|免费参赛|不收取.{0,6}费|学校报销"),
        team=snippets(lines, r"个人赛|个人参赛|组队|每[支个]?(?:参赛)?队.{0,15}[名人队]|团队.{0,12}[一二三四五六七八九十\d][名人]|"
                             r"队员人数|独立参赛|人一组|参赛人数|以个人|人组成|人一队|人组队"),
        content=snippets(lines, r"题目|赛题|赛道|主题|内容为|内容包括|参赛作品|竞赛形式|考查|考察|"
                                r"笔试|机试|答辩|创作|竞赛内容|比赛内容|赛项设置|大赛设置|自主选题"),
        rules=snippets(lines, r"参赛对象|本科生|全日制|须提交|需提交|不得|禁止|仅限|限报|原创|"
                              r"年龄|专业不限|不限专业|年级限制|参赛资格"),
        schedule=snippets(lines, r"\d{1,2}月\d{1,2}日|20\d\d[./-]\d{1,2}[./-]\d{1,2}|"
                                 r"\d+月[上中下]旬|比赛时间|复赛时间|决赛时间|初赛时间", 3),
        deadline=due,
    )
    return item


def sources_from_events(history):
    known = {}
    for event in history["events"] + history.get("extras", []):
        for ref in [event, *event.get("more", [])]:
            path = ARTICLE.fullmatch(ref.get("url", ""))
            if path:
                known[path[2]] = max(known.get(path[2], ""), path[1])
    return known


def collect(fetch, history, old, now):
    known = sources_from_events(history)
    items = {entry["id"]: entry for entry in old["items"]}
    seen_titles = {(x["published"], compact(x["title"])) for x in items.values()}
    heads = {}
    for column, base in COLUMNS.items():
        last = old.get("latest", {}).get(column)
        floor = max(FIRST_DAY, date.fromisoformat(last) - timedelta(days=3)) if last else FIRST_DAY
        previous = None
        for n in range(1, 11):
            rows, more = read_index(fetch(base if n == 1 else base + f"index_{n}.shtml"))
            if previous == rows:
                raise ValueError(f"{column} 分页重复")
            previous = rows
            if n == 1:
                heads[column] = max(r["published"] for r in rows)
                if last and heads[column] < last:
                    raise ValueError(f"{column} 返回过期页面，保留旧数据")
            for row in rows:
                key, stamp = row["id"], row["published"]
                if date.fromisoformat(stamp) > now.date() + timedelta(days=1):
                    raise ValueError("通知日期异常")
                kind = classify(row["title"])
                if not kind or stamp < FIRST_DAY.isoformat() or stamp <= known.get(key, ""):
                    continue
                prior = items.get(key)
                if prior and (prior["published"] > stamp or
                              (prior["published"] == stamp and prior["title"] == row["title"])):
                    continue
                fingerprint = (stamp, compact(row["title"]))
                safe_title = WHEN.sub("", compact(row["title"]).replace("名单", ""))
                if (fingerprint in seen_titles or PRIVATE.search(safe_title)
                        or re.search(r"同学|等\d*人|身份证|个人信息|^\s*[=+@-]", safe_title)):
                    continue
                if kind != "公示" and (prior or key in known):
                    kind = "变更"
                items[key] = summarize(row, kind, fetch)
                seen_titles.add(fingerprint)
            if not more or date.fromisoformat(rows[-1]["published"]) < floor:
                break
        else:
            raise ValueError(f"{column} 超过增量检查上限，未覆盖旧数据")
    return {
        "checkedAt": now.isoformat(timespec="seconds"),
        "latest": heads,
        "items": sorted(items.values(), key=lambda x: (x["published"], x["id"]), reverse=True),
    }


def update(folder, fetch, now):
    feed = folder / "feed.json"
    old = json.loads(feed.read_text("utf-8")) if feed.exists() else {"items": []}
    history = json.loads((folder / "year.json").read_text("utf-8"))
    result = collect(fetch, history, old, now)
    # 两个栏目和所需详情全部成功后才替换原文件，网络失败不更新时间。
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=folder,
                                     delete=False, suffix=".tmp") as tmp:
        json.dump(result, tmp, ensure_ascii=False, indent=2)
        tmp.write("\n")
    Path(tmp.name).replace(feed)
    return result


def main():
    with requests.Session() as session:
        session.headers["User-Agent"] = "CUGB-Competition-Calendar/1.0"
        retries = Retry(total=2, backoff_factor=1, allowed_methods={"GET"},
                        status_forcelist=(429, 500, 502, 503, 504))
        session.mount(HOST, HTTPAdapter(max_retries=retries))

        def fetch(url):
            response = session.get(url, timeout=(8, 20), allow_redirects=False)
            response.raise_for_status()
            if response.status_code != 200:
                raise ValueError("来源返回跳转或空响应")
            return response.content.decode("utf-8")

        result = update(ROOT, fetch, datetime.now(BEIJING))
        print(result["checkedAt"], result["latest"], "保留通知", len(result["items"]))


if __name__ == "__main__":
    main()
