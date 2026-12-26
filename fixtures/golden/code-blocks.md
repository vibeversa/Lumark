# Golden Code Blocks & Syntax Highlighting Fixture

This fixture validates all **12 offline Shiki syntax highlighting languages**, language aliases, fence variations, copy-code behavior, HTML escaping safety, unknown/plain fallbacks, and horizontal scrolling per PRD FR-RENDER-003 and FR-RENDER-004.

---

## 1. All 12 Supported Shiki Languages

### 1.1 Go (`go`)

```go
package main

import (
	"fmt"
	"strings"
)

// Greeter structure representing an entity
type Greeter struct {
	Greeting string
}

func main() {
	g := Greeter{Greeting: "سلام دنیا (Hello World 🌍)"}
	fmt.Println(strings.ToUpper(g.Greeting))
}
```

### 1.2 TypeScript (`typescript`)

```typescript
export interface DocumentSession {
  readonly id: string;
  filename: string;
  isDirty: boolean;
  wordCount: number;
}

export function formatSession(doc: DocumentSession): string {
  const status = doc.isDirty ? '● Unsaved' : 'Saved';
  return `[${doc.id}] ${doc.filename} - ${status} (${doc.wordCount} words)`;
}
```

### 1.3 JavaScript (`javascript`)

```javascript
export async function readSummary(filePath, reader) {
  const text = await reader.read(filePath);
  const lines = text.split(/\r?\n/);
  return { filePath, lineCount: lines.length, empty: text.trim() === '' };
}
```

### 1.4 Python (`python`)

```python
from dataclasses import dataclass

@dataclass
class TextMetrics:
    count: int
    status: str
    emoji: str = "✨"

def compute_metrics(text: str) -> TextMetrics:
    # تابع پردازش متن و کلمات (Persian RTL comment)
    tokens = text.strip().split()
    return TextMetrics(count=len(tokens), status="موفق")

if __name__ == "__main__":
    print(compute_metrics("آزمایش Lumark"))
```

### 1.5 Rust (`rust`)

```rust
#[derive(Debug, Clone)]
pub struct AssetPath {
    raw: String,
}

impl AssetPath {
    pub fn is_safe_relative(&self) -> bool {
        !self.raw.starts_with('/') && !self.raw.contains("..")
    }
}

fn main() {
    let asset = AssetPath { raw: "assets/arch.svg".into() };
    println!("{asset:?} safe={}", asset.is_safe_relative());
}
```

### 1.6 HTML (`html`)

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Lumark Preview</title>
  </head>
  <body>
    <article class="markdown-body" dir="auto">
      <h1>Hello, Lumark!</h1>
    </article>
  </body>
</html>
```

### 1.7 CSS (`css`)

```css
.markdown-content .callout {
  border-inline-start: 4px solid #38bdf8;
  padding: 0.75rem 1rem;
  border-radius: 0.5rem;
  background-color: rgba(56, 189, 248, 0.08);
}
```

### 1.8 JSON (`json`)

```json
{
  "name": "lumark",
  "offline": true,
  "themes": ["github-light", "github-dark"],
  "maxHighlightChars": 50000,
  "maxHighlightLines": 2000
}
```

### 1.9 YAML (`yaml`)

```yaml
app:
  name: Lumark
  mode: read-only
security:
  allowRemoteImages: false
  mermaidSecurityLevel: strict
  katexTrust: false
```

### 1.10 Bash (`bash`)

```bash
#!/usr/bin/env bash
set -euo pipefail

echo "Running unit tests..."
npm --prefix frontend run test:unit
```

### 1.11 SQL (`sql`)

```sql
SELECT d.id, d.filename, COUNT(h.id) AS heading_count
FROM documents AS d
LEFT JOIN headings AS h ON h.document_id = d.id
WHERE d.is_archived = FALSE
GROUP BY d.id, d.filename
ORDER BY heading_count DESC
LIMIT 10;
```

### 1.12 Markdown (`markdown`)

````markdown
# Embedded Markdown Example

- Supports *emphasis*, **bold**, and `inline code`
- Inline math: $E = mc^2$

```ts
export const nested = true;
```
````

---

## 2. Language Aliases & Fence Styles

### Alias `sh` (maps to `bash`) and Tilde Fence (`~~~`)

~~~sh
echo "Rendered via tilde fence with alias 'sh'"
~~~

### Alias `yml` (maps to `yaml`)

```yml
direction: auto
fontFamily: Vazirmatn
```

### Alias `js` (maps to `javascript`)

```js
const ok = ['ts', 'js', 'py', 'rs', 'sh', 'yml', 'md', 'xml'].length === 8;
console.log({ ok });
```

---

## 3. HTML/XSS Escaping Inside Code Blocks

Code blocks must always display HTML/script tags as literal escaped text, never execute them:

```html
<script>window.__never_execute = true; alert('xss')</script>
<img src="x" onerror="alert('never')" />
```

---

## 4. Unknown Language Fallback

```customunknownlanguage
DEFINE ENTITY Customer {
    PRIMARY_KEY id: UUID
    FIELD name: STRING(100)
    CONSTRAINT check_positive_balance CHECK(balance >= 0)
}
```

---

## 5. Plain Code Block Without Language Identifier

```
Plain log lines without syntax highlight identifier:
2026-10-24 14:00:00 [INFO] Markdown viewer started
2026-10-24 14:00:01 [DEBUG] Initialized Shiki offline grammars
```

---

## 6. Long Lines Testing Horizontal Scrolling

```bash
curl -X POST "https://api.internal.local/v1/projects/markdown-viewer/deployments?env=production&region=us-east-1&validate=true&notify=team-leads" -H "Authorization: Bearer mock_token_for_length_testing_without_line_wrap_demonstrating_horizontal_scrolling" -H "Content-Type: application/json" -d '{"version":"1.0.0","commit":"85e3726","artifacts":["app-linux-amd64","app-windows-x64.exe"]}'
```
