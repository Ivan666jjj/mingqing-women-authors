# 明清女性著作数据库 · 作者—家族—地理（v0.6）

《数字人文与历史研究》2026 秋 A 类课程项目。把 **4,663 位**明代、清代女性作者的分布、家族群、生卒时间与 **4,271 部**著作做成一张可交互的网页：省级分布、坐标点、家族群、生年时间轴与著作索引联动；页面数据外置在 `data/`（jsDelivr 优先、本地回退），整目录可离线打开。

- 在线页面：<https://ivan666jjj.github.io/mingqing-women-authors/>
- 一分钟演示：<https://ivan666jjj.github.io/mingqing-women-authors/demo.mp4>（也嵌在 PPT 第 31 页）
- 数据规模：4,663 人（明 503 / 清 4,160）· 4,271 部 · 2,464 个坐标
- 构成：Wikidata 原抽样 3,269 人 + CBDB 有著作增补 1,394 人
- 来源：Wikidata（CC0）+ CBDB（CC BY-NC-SA 4.0）

## v0.6 更新

1. **液态玻璃版式**：浮动玻璃面板、圆角、系统字体；配色与圆明园复原站一致（纸色 / 朱红 / 黄铜）；地图去掉图廓与经纬网，只留比例尺与省名；点位分三级——实心本人、空心父/夫籍推定、淡点据简介。
2. **搜索升级**：拼音全拼与首字母（`gu taiqing`、`g tq`）、繁简互通（`顧太清`）、一字容错（`顾大清`）、命中高亮、空结果给建议。
3. **筛选即洞察**：地图与时间轴之间的题注随筛选实时生成，如「清代 · 江苏：312 位，其中 189 位留有著作……」，并标出最集中的十年与籍贯。
4. **时间轴播放器**：▶ 从 1390 年逐十年播放到 1930 年，地图逐段生长并显示累计人数；可暂停、重播。
5. **方法与来源页**：收录口径、四源对应率、坐标分级、民族推定规则、已知缺口、版本与引用格式。
6. **逐条引文**：人物卡与著作卡可「复制引文」，含 QID / CBDB ID / 版本 / 日期 / 链接。
7. **讲台模式**：按 `F` 隐藏书目栏、放大字号与地图，适合投影；`Esc` 退出。
8. **联动与细节**：著作页随朝代/省份/时间筛选收窄；家系图节点可点开；相近的人推荐（同父/同夫/同籍/同代）；复制链接 toast；A3 横向打印样式。

## 数据

`data/authors.json`：一人一条。主要字段

| 字段 | 含义 |
|---|---|
| `q` / `n` / `d` | QID（或 `B` 开头的 CBDB ID）/ 姓名（保留原字形）/ 朝代 |
| `b` / `dd` | 生年 / 卒年（仅年，未知为 null） |
| `p` / `pl` | 今属省级政区 / 籍贯原文 |
| `x` / `y` / `gs` | 经纬度 / 坐标来源：`self`、`cbdb`、`father`、`spouse`、`cbdb_father`、`cbdb_spouse`、`desc` |
| `z` / `h` / `a` | 字 / 号 / 又作 |
| `e` / `ei` | CBDB 有据民族 / 按省推定（仅「漢」，且排除北京与满洲姓氏线索） |
| `f` / `fq` / `sx` / `sq` | 父、夫姓名与 QID |
| `kn` / `kc` / `k` | 家系名单 / 亲属数 / 分类计数 |
| `wl` / `in` | 著作数组（`{q,t,src,role}`）/ 见于的总集 |
| `st` / `ac` / `as` | CBDB 身份标签 / 交游条数 / 交游样例 |
| `sc` / `nsrc` | CBDB 文献出处条数 / 史料依据书名 |
| `ad` | 是否为 CBDB 增补（1 为是） |

`data/stats.json`：总数、朝代、完整度、坐标分级、省份计数。`works` 为「有著作的人数」，`worksTitles` 为去重题名数。

### 完整度（分母 4,663）

| 字段 | 有值 | 占比 |
|---|---|---|
| 夫 | 2,206 | 47.3% |
| 父 | 1,212 | 26.0% |
| 生年 | 628 | 13.5% |
| 卒年 | 624 | 13.4% |
| 可知省份（含推定） | 2,526 | 54.2% |
| 坐标（含推定） | 2,464 | 52.8% |
| 坐标（本人籍贯） | 1,910 | 41.0% |
| 有著作 | 3,186 | 68.3% |

### 民族推定

CBDB 有民族记录 593 人（汉 586、满 6、蒙古 1）。其余有省份、不在边疆省份且无满洲姓氏线索者，按「汉族（推定）」标注 2,091 人，全部写明「推定」，不与有据记录混算。北京（旗籍集中）与覺羅、那拉、鈕祜祿等姓氏一律不推定，留作「未记」。

## CBDB 深挖

Wikidata 的 `P497`（CBDB ID）把 **3,235 / 3,269（98.9%）** 直接连到 CBDB。除籍贯与正名外，另取出：字 1,403 人、室名/别号 286 人、亲属 2,575 人、身份标签 166 人、撰著者或角色未詳的著述（并入著作页，题名 4,271 部）、交游/序跋 733 人、文献出处 3,245 条。

1,003 位作者的 Wikidata 中文标签是籍贯而非姓名（如「常熟」「瓊州府」），已按 `BIOG_MAIN.c_name_chn` 取回正名；CBDB 记作「某氏（某人妻/女）」的，显示「某氏」，关系放进 `nn`，原标签保留在 `no`。

### 接入方法（可复现）

```sql
-- 1) 导入 Wikidata → CBDB 对照（3235 个 QID）
CREATE TABLE wdmap(qid TEXT, cbdbid TEXT);
-- cbdbid 带前导零，比较时必须 CAST(... AS INTEGER)
-- 2) 本人籍贯 + 坐标
SELECT m.qid, c.c_name_chn, c.x_coord, c.y_coord
FROM wdmap m
JOIN BIOG_ADDR_DATA a ON a.c_personid = CAST(m.cbdbid AS INTEGER) AND a.c_addr_type = 1
JOIN ADDR_CODES c ON c.c_addr_id = a.c_addr_id
WHERE c.x_coord <> 0;
-- 3) 父/夫籍贯推定（code 75 = 父，134 = 丈夫）
SELECT m.qid, k.c_kin_code, c.c_name_chn, c.x_coord, c.y_coord
FROM wdmap m
JOIN KIN_DATA k ON k.c_personid = CAST(m.cbdbid AS INTEGER) AND k.c_kin_code IN (75,134)
JOIN BIOG_ADDR_DATA a ON a.c_personid = k.c_kin_id AND a.c_addr_type = 1
JOIN ADDR_CODES c ON c.c_addr_id = a.c_addr_id AND c.x_coord <> 0;
```

CBDB 下载：`https://hf-mirror.com/datasets/cbdb/cbdb-sqlite/resolve/main/latest.zip`（133 MB，解压 547 MB）；备用 Harvard Dataverse `doi:10.7910/DVN/PAGGQS`。

## 检索口径

```sparql
?p wdt:P31 wd:Q5 ;           # 人
   wdt:P21 wd:Q6581072 ;     # 女性
   wdt:P106 ?occ .           # 诗人(Q49757) 或 作家(Q36180)
   wdt:P27 ?dyn .            # 国籍：明(Q9903) 或 清(Q8733)
```

通过 QLever 端点抓取（`https://qlever.cs.uni-freiburg.de/api/wikidata`），按 QID 去重、坐标点面判定省份。

## 可视化与交互

- 省级 choropleth（6 档，对数分档）＋ 2,464 个坐标点（明赭红 / 清黛青）＋ 生年十年柱。
- 版式：左侧 300px 书目栏，地图占满；详情以浮动卡片出现（手机为底部抽屉）。
- 搜索：`/` 或 `⌘K`，一次搜人物、著作、省份、朝代；`↑↓` 选择、`Enter` 打开。
- 筛选：朝代分段、省份下拉、时间轴点选、家族群、含推定开关；筛选状态写入 URL。
- 家族群：同一 `father_qid` 为同父姊妹群（132 组、311 人），同一 `spouse_qid` 为同夫群（44 组、97 人）；家系图节点可点。
- 著作页：题名、作者、朝代筛选与人物双向绑定；支持 `#work=QID` 直达。
- 构成页：区域占比与民族构成，可切「原抽样 / 含增补」。
- 讲台模式：`F` 进入/退出；打印为 A3 横向。
- 导出：按当前筛选导出 CSV（UTF-8 BOM）。

## 标准地图

页面右上「标准地图」内置自然资源部标准地图：**中国地图 1:1000万 分省设色（无邻国），审图号 GS(2022)4312号**，含台湾岛、钓鱼岛、赤尾屿与南海诸岛（西沙/中沙/南沙、曾母暗沙、九段线）附图。图片未作任何改动（`maps/standard_china_GS2022-4312.jpg`）；直接使用须标注审图号。

来源：[自然资源部标准地图服务](https://bzdt.ch.mnr.gov.cn/)。原始 JPG（5,825×7,248）与 EPS 保存在本地交付目录，未入库。

## 底图与边界声明

交互底图为 [Natural Earth](https://www.naturalearthdata.com/) 1:50m Admin-1 派生（**公有领域**），34 个省级单元，经 mapshaper 拓扑简化。

**该底图按国际通行的 Natural Earth 数据绘制：藏南按印度主张、且不含南海诸岛与九段线，仅作示意，不作国界依据。** 正式发表须改用带审图号的标准地图，或 CHGIS 历史政区。

## 目录

```
index.html                 页面（数据外置）
data/mq-payload.json       作者/著作载荷
data/mq-geo.json           省级底图
data/mq-spell.json         拼音索引
data/mq-t2s.json           简繁映射
data/authors.json          作者数据
data/stats.json            统计
data/provinces.geojson     省级底图
maps/standard_china_GS2022-4312.jpg
```

## 许可与引用

- 人物数据：Wikidata，**CC0**。
- CBDB 派生字段（籍贯、亲属、生卒、著述）：CBDB，**CC BY-NC-SA 4.0**；合并数据集按同许可提供。
- 底图：Natural Earth，公有领域。页面代码可自由修改、复用。

引用建议：

> 明清女性著作的作者—家族—地理数据库（v0.6），2026-12-09。数据来源：Wikidata（CC0）、CBDB（CC BY-NC-SA 4.0）。

## 已知限制

1. 生年 13.5%、卒年 13.4%，时间轴只能呈现有生年者；这是史料与开放数据的缺口，不是漏采。
2. 坐标 52.8% 含推定；亲属推定以空心点表示，只作分布参考。
3. 著作题名主要来自 Wikidata 与 CBDB 的集/稿著录，卷数、版本、刊年、藏地未著录；篇目级数据需 [MHDB](https://digital.library.mcgill.ca/mingqing/) 授权。
4. 民族按省推定仅作辅助，已排除北京与满洲姓氏线索；仍有误判可能，引用时请以有据记录为准。
5. 同名未消歧（按 QID 区分）；家族群依赖父/夫 QID。
6. 卒年有 29 人晚于 1912 年（最大 2016），疑为 Wikidata 录入错误，未剔除；时间轴只用生年。
