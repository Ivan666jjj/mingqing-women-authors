# 明清女性著作数据库 · 作者—家族—地理（可视化原型）

《数字人文与历史研究》2026 秋 A 类课程项目。把 3,269 位明代、清代女性作者的**分布、家族群与生卒时间**做成一张可交互的网页：省级分布（choropleth）、有坐标者的点、同父姊妹群与同夫群、生年时间轴，四者联动。

- 在线页面：<https://ivan666jjj.github.io/mingqing-women-authors/>（单文件，数据已内联，可离线打开）
- 数据规模：3,269 人（明 386 / 清 2,883）
- 数据来源：Wikidata，CC0

## 数据

`data/authors.json`：一人一条，字段

| 字段 | 含义 |
|---|---|
| `q` / `n` / `d` | Wikidata QID / 姓名（保留原字形）/ 朝代 |
| `b` / `dd` | 生年 / 卒年（仅年，未知为 null） |
| `p` / `pl` | 今属省级政区 / 籍贯原文 |
| `x` / `y` | 经度 / 纬度（WGS84） |
| `gs` | 坐标来源：`self` Wikidata 本人出生地、`cbdb` CBDB 本人籍贯、`father`/`spouse` Wikidata 父/夫出生地、`cbdb_father`/`cbdb_spouse` CBDB 父/夫籍贯、`desc` 简介「今某地」 |
| `f` / `fq` | 父名 / 父 QID |
| `sx` / `sq` | 夫名 / 夫 QID |
| `w` | 作品题名（多部以「；」分隔） |
| `wl` | 作品数组：`[{q: 作品 QID, t: 题名}]`，用于人—书绑定 |
| `t` | 简介（截断 140 字） |
| `s` | 姓名＋作品＋简介的简体串，供简体搜索 |

`data/stats.json`：总数、朝代、各字段完整度、省份前十。

### 完整度（分母 3,269）

| 字段 | 有值 | 占比 |
|---|---|---|
| 夫 | 2,163 | 66.2% |
| 父 | 1,192 | 36.5% |
| 生年 | 622 | 19.0% |
| 卒年 | 618 | 18.9% |
| 可知省份（含推定） | 1,245 | 38.1% |
| 坐标（含推定） | 1,182 | 36.2% |
| 坐标（本人籍贯） | 628 | 19.2% |
| 作品题名 | 158 | 4.8% |

### CBDB 深挖

除籍贯与正名外，另从 CBDB 取出：字 1,403 人、室名/别号 286 人、亲属 2,575 人（夫 2,202、父 1,212、姐妹 654、子 298…）、身份标签 166 人、撰著者著述 78 部、交游/序跋 733 人（2,313 条）、文献出处 3,245 条；详情卡逐项显示。

### 姓名规范化

1,003 位作者的 Wikidata 中文标签是籍贯而非姓名（如「常熟」「瓊州府」）。已按 P497 从 CBDB `BIOG_MAIN.c_name_chn` 取回正名（如「侯芝」「吳星環」）；CBDB 记作「某氏（某人妻/女）」的，显示「某氏」，关系放进 `nn`。原标签保留在 `no`，详情卡可回查。

### 本次补充（相对原始包）

关键发现：本库 98.9% 的记录（3,235 / 3,269）在 Wikidata 上带 **CBDB 人物 ID（P497）**，可与哈佛 CBDB 直接一一对应，无需中文名匹配。

1. **CBDB 本人籍贯**：JOIN `BIOG_ADDR_DATA`（`c_addr_type = 1`）取籍贯与坐标，新增 487 人，本人坐标达 **628 人（19.2%）**。
2. **CBDB 父/夫籍贯推定**：通过 `KIN_DATA`（父 = code 75，夫 = 134）取男性亲属籍贯，新增 511 人，合计 **1,182 人（36.2%）**。推定点在页面上是**空心圈**，可一键关闭，不与本人籍贯混算。
3. **Wikidata 父/夫出生地**：为无 CBDB 记录者补 43 人。
4. **简介地名**：从「今湖南溆浦」一类表述补出 64 人的今属省（无坐标）。
5. 可知今属省份由 140 增至 **1,245**（4.3% → 38.1%，含推定）。

> 仍缺的部分是来源的结构性偏差：CBDB 收录女性 59,117 人，其中有籍贯者仅 10,438 人。地图上的空白不是漏采；著作题名（4.8%）需 MHDB 授权。

### CBDB 接入方法（可复现）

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

CBDB 下载：`https://hf-mirror.com/datasets/cbdb/cbdb-sqlite/resolve/main/latest.zip`（133 MB，解压 547 MB）；
备用：Harvard Dataverse `doi:10.7910/DVN/PAGGQS`。哈佛原站与 huggingface.co 在本机网络下不可达。

## 检索口径

```sparql
?p wdt:P31 wd:Q5 ;           # 人
   wdt:P21 wd:Q6581072 ;     # 女性
   wdt:P106 ?occ .           # 诗人(Q49757) 或 作家(Q36180)
   wdt:P27 ?dyn .            # 国籍：明(Q9903) 或 清(Q8733)
```

通过 QLever 端点抓取（`https://qlever.cs.uni-freiburg.de/api/wikidata`），再按 QID 去重、坐标点面判定省份。

## 可视化

- 纯 HTML/CSS/JS，无构建、无外部依赖；底图与数据在生成时内联。
- 省级 choropleth（6 档）＋ 204 个坐标点（明 赭红 / 清 黛青）＋ 生年十年柱状时间轴。
- 版式：左侧 300px 书目栏 + 地图占满；详情只在选中时以浮动卡片出现（手机为底部抽屉），空选不占位。
- 交互：页头「搜索」或 `/`、`⌘K` 打开命令面板，一次搜人物、著作、省份；省份用下拉、生年用时间轴筛选；朝代用文字分段。
- 其他：按姓名/生年排序、家族群高亮、视图缩放（全国/江南/华北/华南/西南，可拖动）、URL 状态、CSV 导出。
- 键盘：`/` 或 `⌘K` 搜索，`↑↓` 选择、`Enter` 打开，`Esc` 依次关闭面板/家族群/筛选/详情。
- 详情卡：同父姊妹/同夫快捷入口、坐标来源徽标、复制链接、关闭。
- 家族群：同一 `father_qid` 的作者归为「同父姊妹群」（131 组、309 人）；同一 `spouse_qid` 归为「同夫群」（44 组、97 人）。
- **构成页**：区域占比（江浙/皖赣/闽粤/华北/华中/西南/其他，按明/清切换）与民族构成；民族仅 593 人有记录，未详单列、不做推断。
- **人物—著作绑定**：166 部题名（158 位作者）按 Wikidata P800/P50 与作者双向绑定。人物卡里的作品可点开；「著作」页可按题名/作者搜索、按朝代筛选，著作卡里的作者可点回人物；支持 `#work=QID` 直达。

## 标准地图

页面右上「标准地图」内置自然资源部标准地图：**中国地图 1:1000万 分省设色（无邻国），审图号 GS(2022)4312号**，自然资源部监制，含台湾岛、钓鱼岛、赤尾屿与南海诸岛（西沙/中沙/南沙、曾母暗沙、九段线）附图。图片未作任何改动（`maps/standard_china_GS2022-4312.jpg`，2000 px 高，277 KB）；直接使用须标注审图号。

来源：[自然资源部标准地图服务](https://bzdt.ch.mnr.gov.cn/)（“中国全图”分类，2022 年版）。原始 JPG（5,825×7,248，7.5 MB）与 EPS（22 MB）保存在本地交付目录，未入库。

## 底图与边界声明

交互视图的底图为 [Natural Earth](https://www.naturalearthdata.com/) 1:50m Admin-1 派生（**公有领域**），34 个省级单元，经 mapshaper 拓扑简化至约 106 KB；**合规参照以页面内置的标准地图为准**。

**该底图按国际通行的 Natural Earth 数据绘制：藏南按印度主张、且不含南海诸岛与九段线，仅作示意，不作国界依据。** 正式发表或公开出版须改用[自然资源部标准地图服务](https://bzdt.ch.mnr.gov.cn/)带审图号的底图（改动即需送审），或 CHGIS 历史政区。

## 目录

```
index.html                 单文件页面（可直接打开）
data/authors.json          作者数据
data/stats.json            统计
data/provinces.geojson     省级底图
```

## 许可与引用

- 人物数据：Wikidata，**CC0**；CBDB 派生字段（籍贯、亲属、生卒）来自 CBDB，**CC BY-NC-SA 4.0**（非商业、相同方式共享）。
- 因此本数据集的合并版本按 **CC BY-NC-SA 4.0** 提供；仅 Wikidata 的原始字段仍为 CC0。
- 底图：Natural Earth，公有领域。
- 页面代码：可自由修改、复用。

引用建议：

> 明清女性著作的作者—家族—地理数据库（可视化原型 v0.2），2026。数据来源：Wikidata（CC0）。

## 已知限制

1. 坐标仅覆盖 6.2%，其中 63 人为亲属籍贯推定。
2. 作品题名仅 4.8%，不足以支撑书目分析。
3. 同名未消歧（原型按 QID 区分）；家族群依赖 Wikidata 的父/夫 QID，缺 QID 者不入群。
4. 卒年有 29 人晚于 1912 年（最大 2016），疑为 Wikidata 录入错误，未剔除；时间轴只用生年。
