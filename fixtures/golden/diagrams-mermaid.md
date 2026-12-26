# Mermaid Diagrams Golden Fixture Suite

This document tests offline rendering of Mermaid diagrams (v11.4.1, `securityLevel: 'strict'`) across core and extended diagram types, multilingual Persian/RTL labels, subgraphs, and graceful syntax-error fallback per PRD FR-RENDER-005 and FR-RENDER-009.

---

## 1. Flowchart Diagram (with Subgraph)

```mermaid
flowchart TD
  Start([Start Process]) --> Input[/User Inputs Markdown/]
  subgraph Pipeline["AST Rendering Pipeline"]
    direction TB
    Check{Valid Syntax?}
    Check -->|Yes| AST[Build Document AST]
    Check -->|No| Error[Display Syntax Error Card]
    AST --> Render[Render Sanitized SVG]
    Error --> Fallback[Show Raw Source]
  end
  Input --> Check
  Render --> End([Document View Ready])
  Fallback --> End
```

---

## 2. Sequence Diagram

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as AppShell (React)
  participant Renderer as MermaidBlock
  participant Adapter as MermaidAdapter (Strict)

  User->>UI: Open Markdown with Mermaid fence
  UI->>Renderer: Mount MermaidBlock(rawCode)
  Renderer->>Adapter: renderMermaid(rawCode, options)
  Adapter-->>Renderer: Return sanitized SVG string
  Renderer-->>UI: Display responsive SVG in LTR container
  UI-->>User: Rendered vector diagram
```

---

## 3. Class Diagram

```mermaid
classDiagram
  class DocumentService {
    +OpenFile(path: string) Document
    +SaveSettings(settings: Settings) bool
  }
  class TabManager {
    +ActiveTabId: string
    +OpenTab(doc: Document) void
    +CloseTab(id: string) void
  }
  class MarkdownViewer {
    +content: string
    +render() JSX
  }
  DocumentService <|-- TabManager : communicates with
  TabManager *-- MarkdownViewer : displays
```

---

## 4. State Diagram

```mermaid
stateDiagram-v2
  [*] --> Uninitialized
  Uninitialized --> Loading : Load Document
  Loading --> Rendered : Valid Markdown & Mermaid
  Loading --> ErrorFallback : Syntax Exception Caught
  Rendered --> [*] : Close Tab
  ErrorFallback --> [*] : Close Tab
```

---

## 5. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
  WORKSPACE ||--|{ DOCUMENT : contains
  DOCUMENT ||--o{ DIAGRAM : embeds
  DOCUMENT {
    string id
    string title
    string filepath
  }
  DIAGRAM {
    string diagramType
    string rawSource
    boolean isValid
  }
```

---

## 6. Gantt Chart

```mermaid
gantt
  title Markdown Viewer Development Roadmap
  dateFormat YYYY-MM-DD
  section Core Infrastructure
  Native Lifecycle & Tabs       :done, p1, 2026-10-01, 2026-10-10
  CommonMark & Core Pipeline    :done, p2, 2026-10-11, 2026-10-20
  section Advanced Features
  Mermaid Offline Rendering     :active, p3, 2026-10-21, 2026-10-25
  LaTeX Math & KaTeX            :p4, 2026-10-26, 2026-10-31
```

---

## 7. Pie Chart

```mermaid
pie showData
  title Fixture Content Categories
  "Markdown & GFM" : 30
  "Code & Shiki" : 25
  "Math (KaTeX)" : 15
  "Mermaid Diagrams" : 15
  "Bidi & Semantic HTML" : 15
```

---

## 8. Git Graph

```mermaid
gitGraph
  commit id: "init"
  branch feat/mermaid
  checkout feat/mermaid
  commit id: "add-strict-adapter"
  commit id: "add-svg-sanitizer"
  checkout main
  merge feat/mermaid id: "merge-mermaid"
  commit id: "release-v0.1"
```

---

## 9. User Journey

```mermaid
journey
  title Reading a Technical Markdown Document
  section Opening
    Double-click .md file: 5: User
    Single-instance IPC forwards path: 4: App
  section Reading
    Browse TOC scrollspy: 5: User
    Search with Ctrl+F: 4: User
    Copy code block: 5: User
```

---

## 10. Mindmap

```mermaid
mindmap
  root((Lumark))
    Rendering
      CommonMark & GFM
      Shiki (12 langs)
      KaTeX Math
      Mermaid SVG
    Languages
      English LTR
      Persian RTL
      Arabic RTL
    Security
      Sanitized HTML
      Scoped CSS
      Offline Only
```

---

## 11. Timeline

```mermaid
timeline
  title Lumark Milestones
  Phase 1 : Feasibility Spike : Single-Instance IPC
  Phase 2 : CommonMark & GFM : Shiki Code Blocks
  Phase 3 : Mermaid Diagrams : KaTeX Math
  Phase 4 : HTML/CSS Sanitizer : Adversarial Corpus
  Phase 5 : Bidi & RTL Engine : Golden Fixtures
```

---

## 12. Persian / Multilingual Labels (Vazirmatn Font Stack)

```mermaid
flowchart LR
  A[بارگذاری سند] --> B{بررسی امنیت}
  B -->|مجاز| C[نمایش نهایی]
  B -->|مسدود| D[خطای امنیتی]
```

---

## 13. Graceful Error Fallback (Invalid Syntax)

The block below intentionally contains invalid Mermaid syntax. Lumark must isolate the error in a readable error card and keep rendering subsequent sections:

```mermaid
flowchart TD
  Broken -->>|invalid arrow syntax
```

Content after an invalid Mermaid diagram continues to render normally.
