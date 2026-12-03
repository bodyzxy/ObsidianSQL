# ObsidianSQL

**ObsidianSQL** is a modern, artistic macOS database management studio and SQL client crafted with a **Warm White, Obsidian Black, and Burnt Orange** glassmorphism aesthetic. Built with Electron, React, TypeScript, and Node.js, it combines the power of full-featured database administration with a clean, distraction-free workspace and built-in SQL accountability.

[中文文档 / Chinese Documentation](#中文文档)

---

## Key Features

- **11 Database Engines Supported**  
  Connect seamlessly to **MySQL, MariaDB, TiDB, PostgreSQL, CockroachDB, SQLite, SQL Server, Oracle, ClickHouse, Redis, and MongoDB**.
- **Tabbed Data Browser & Spacious SQL Script Editor**  
  - **Left-click any table** to open a full-height Data Grid with `WHERE` filtering, inline double-click cell editing, row deletion, batch **Import (CSV / JSON / SQL)**, and one-click **Export (CSV / JSON / SQL)**.  
  - **Right-click a table** (or click `+ New SQL Script`) to open spacious, multi-tab SQL editors featuring schema-aware autocomplete, quick SQL formatting, full-height editor expansion, and **Run Selected SQL** (`⌘ + Enter`).
- **Quick Schema Drawer (`⌘ + I`)**  
  Inspect indexes and edit column data types/lengths (e.g., `char(50)` → `char(100)`), nullability, and default values side-by-side while writing SQL—no constant tab switching required.
- **Full Schema Designer & ER Diagram**  
  Add, rename, alter, or drop columns; view, create, and drop indexes (`PRIMARY`, `UNIQUE`, `INDEX`); inspect foreign keys and `CREATE TABLE` DDL; and visualize table relationships in an interactive **ER Diagram**.
- **SQL Audit & Operation Log (7-Day Default, Customizable)**  
  Every query, inline data edit, and schema alteration is persistently logged with the **full SQL statement**, **machine source IP**, hostname, execution duration, and status. Retention defaults to **7 days** (customizable in-app) with one-click **Inspect / Restore**.

---

## Development & macOS Packaging

```bash
# Install dependencies
npm install

# Run in development mode
npm run dev

# Build and package macOS .dmg / .app
npm run pack:mac
```

---

## 中文文档

**ObsidianSQL** 是一款采用 **暖白 + 曜黑 + 焦橙** 玻璃拟态视觉风格的 macOS 数据库管理与 SQL 审计工具，基于 Electron、React、TypeScript 与 Node.js 构建，兼顾专业数据库管理能力、流畅动效与全量操作溯源。

### 核心功能

- **支持 11 种主流数据库引擎**  
  原生适配 **MySQL、MariaDB、TiDB、PostgreSQL、CockroachDB、SQLite、SQL Server、Oracle、ClickHouse、Redis、MongoDB**。
- **表数据浏览与独立 SQL 脚本工作台**  
  - **左键点击表名**：直接打开全屏数据网格，支持 `WHERE` 条件过滤、双击单元格直接修改数据、删除行、批量 **导入数据（CSV / JSON / SQL）** 及一键 **导出（CSV / JSON / SQL）**。  
  - **右键菜单 / 新建 SQL 脚本**：打开宽敞的多标签 SQL 编辑器，支持表名与字段自动补全、SQL 格式化、编辑区放大全屏，以及**选中部分 SQL 单独执行**（`⌘ + Enter`）。
- **免切屏表结构速查抽屉（`⌘ + I`）**  
  写 SQL 时可随时在右侧呼出暖白磨砂抽屉，直接对照索引并修改字段类型/长度（如 `char(50)` → `char(100)`）、`NULL` 约束与默认值。
- **完整表结构设计器与 ER 关系图**  
  支持新增/重命名/修改/删除字段，查看、创建和删除索引，查看外键与 `CREATE TABLE` DDL，并自动生成全库 **ER 实体关系图**。
- **全量 SQL 审计日志与 IP 溯源（默认保留 7 天，可自定义）**  
  所有查询、表格改数与表结构变更均会自动记录**完整 SQL 语句、执行机器源 IP、主机名、耗时与状态**；默认保留 **7 天**（支持自定义保留天数与自动清理），并支持点击 **Inspect / Restore** 查看详情与一键载入恢复。
