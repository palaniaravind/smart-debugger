require("dotenv").config();
const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");
const Groq = require("groq-sdk");
const path = require("path");

const app = express();

// ─────────────────────────────────────────────
// GROQ AI SETUP
// Get free key from: console.groq.com
// ─────────────────────────────────────────────
const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY,
});

// ─────────────────────────────────────────────
// MIDDLEWARE
// ─────────────────────────────────────────────
app.use(cors({ origin: true }));
app.use(bodyParser.json());
app.use(express.static(__dirname));

// ─────────────────────────────────────────────
// SERVE index.html AT ROOT
// ─────────────────────────────────────────────
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
});


// ─────────────────────────────────────────────
// LANGUAGE-SPECIFIC DEEP PROMPT BUILDER
// ─────────────────────────────────────────────
function buildPrompt(language, code) {

    const langGuides = {

        PYTHON: `
PYTHON-SPECIFIC CHECKS:
- Missing colons after if/elif/else/for/while/def/class/try/except/finally/with
- Indentation errors (wrong spaces, mixing tabs and spaces)
- Using = instead of == in conditions
- Missing parentheses in print() — Python 3 syntax
- Undefined variables or functions used before declaration
- Wrong data type operations (adding string + integer without conversion)
- Missing return statement in functions that should return a value
- Infinite loops (while True without break)
- Wrong list/dict/set syntax
- f-string syntax errors
- Incorrect range() usage
- Division by zero possibilities
- Index out of range possibilities
- Wrong exception handling syntax
- Mutable default arguments in functions (def foo(x=[]))
- Comparing with None using == instead of 'is'
- Missing self in class methods
- __init__ not defined in class
- Variable used outside its scope`,

        JAVA: `
JAVA-SPECIFIC CHECKS:
- Missing semicolons at end of statements
- Missing curly braces for if/else/for/while blocks
- Wrong or missing access modifiers
- Missing return type or wrong return type in methods
- Missing return statement in non-void methods
- Unmatched parentheses, brackets, or braces
- Wrong main method signature (must be: public static void main(String[] args))
- NullPointerException possibilities
- Array index out of bounds possibilities
- Type mismatch errors (assigning wrong type to variable)
- Missing import statements
- Wrong constructor definition
- Static method accessing non-static members
- String comparison using == instead of .equals()
- Missing break in switch cases causing fall-through
- Unreachable code after return statement
- Integer overflow possibilities
- Wrong casting between incompatible types
- Class name not matching file convention`,

        JAVASCRIPT: `
JAVASCRIPT-SPECIFIC CHECKS:
- Unmatched curly braces, parentheses, square brackets
- Missing semicolons where required
- Using var instead of let/const (scope issues)
- == vs === comparison type issues
- Undefined variables or functions
- Async/await without try/catch error handling
- Missing return in functions/arrow functions
- Wrong use of 'this' keyword
- Accessing properties of undefined/null
- Missing comma between object properties or array elements
- Template literal syntax errors (unclosed backticks)
- Destructuring errors
- Wrong arrow function syntax
- Import/export syntax errors
- Missing closing quotes in strings
- Infinite loops or missing loop termination
- Memory leak risks (event listeners not removed)`,

        C: `
C/C++-SPECIFIC CHECKS:
- Missing semicolons at end of statements
- Unmatched curly braces or parentheses
- Missing #include statements (stdio.h, stdlib.h, string.h etc.)
- Wrong main() return type (should be int)
- Missing return 0 in main()
- Pointer errors (dereferencing null or uninitialized pointers)
- Buffer overflow risks (using gets(), strcpy without size check)
- Memory leaks (malloc/calloc without free)
- Wrong format specifiers in printf/scanf (%d for float, %f for int)
- Array out of bounds access
- Using uninitialized variables
- Missing & in scanf for non-pointer variables
- Wrong struct/union syntax
- Dangling pointer usage
- Integer overflow possibilities
- Implicit function declarations
- Void function returning a value`,

        HTML: `
HTML-SPECIFIC CHECKS:
- Unclosed tags (missing closing </tag>)
- Wrong nesting of tags (e.g. closing in wrong order)
- Missing required attributes (img without alt, a without href, input without type)
- Deprecated HTML tags (font, center, marquee, blink, frame)
- Missing DOCTYPE declaration
- Missing html, head, or body tags
- Missing title tag in head
- Wrong attribute syntax (missing quotes around attribute values)
- Duplicate id attributes on same page
- Self-closing tags used incorrectly
- Missing meta charset declaration
- Table structure errors (td outside tr, tr outside table)
- Form without action or method attribute
- Missing label elements for form inputs
- Script tag placement issues
- Invalid characters in id or class names`,

        SQL: `
SQL-SPECIFIC CHECKS:
- Missing semicolon at end of statements
- Wrong SQL syntax (SELECT, FROM, WHERE, JOIN, GROUP BY, ORDER BY)
- Missing quotes around string values
- Wrong data types in CREATE TABLE
- Missing PRIMARY KEY definition
- Using reserved keywords as column/table names without backticks
- Wrong JOIN syntax (missing ON clause)
- Missing WHERE clause in UPDATE or DELETE (dangerous — updates all rows)
- Incorrect aggregate function usage without GROUP BY
- Wrong ORDER of clauses (WHERE must come before GROUP BY)
- Subquery syntax errors
- Missing FOREIGN KEY constraints
- Wrong LIKE pattern syntax
- Division by zero in calculations
- NULL handling issues (comparing with = instead of IS NULL)
- Wrong INSERT syntax (column count mismatch with values)`,

        PHP: `
PHP-SPECIFIC CHECKS:
- Missing $ before variable names
- Missing semicolons at end of statements
- Unmatched curly braces or parentheses
- Missing opening <?php tag
- Wrong string concatenation (using + instead of . for strings)
- Undefined variables
- Wrong array syntax (old array() vs new [] syntax)
- Missing quotes around array keys
- Wrong function declaration syntax
- SQL injection risks (using $_GET/$_POST directly in queries)
- Missing error handling for database operations
- Wrong include/require syntax
- echo vs print usage
- Wrong comparison operators (= vs ==)
- Missing closing ?> tag (optional but sometimes causes issues)
- Wrong superglobal variable names ($_GET, $_POST, $_SESSION)
- Undefined function calls`
    };

    const guide = langGuides[language] || `Perform comprehensive error analysis for ${language} code.`;

    return `You are a senior ${language} developer and code reviewer with 20 years of experience.

Perform a DEEP and COMPREHENSIVE analysis of the following ${language} code.

${guide}

GENERAL CHECKS (apply to all languages):
- Logic errors (wrong conditions, off-by-one, wrong operators)
- Dead code that can never execute
- Security vulnerabilities
- Performance issues
- Missing error handling
- Edge cases not handled (empty input, null values, negative numbers)
- Naming convention violations
- Code style issues and best practice violations

CODE TO ANALYZE:
\`\`\`${language.toLowerCase()}
${code}
\`\`\`

IMPORTANT INSTRUCTIONS:
1. Find ALL errors — both MAJOR (causes crashes or wrong output) and MINOR (bad practice, style)
2. For each error mention the LINE NUMBER where possible
3. Label each error as [MAJOR] or [MINOR]
4. If no errors exist say so clearly
5. Give the complete corrected version of the code

Respond ONLY with valid JSON in this exact format (no markdown, no text outside JSON):
{
  "errors_found": true,
  "error_count": 3,
  "severity": "HIGH",
  "result": "Line 3 [MAJOR]: Missing semicolon after variable declaration.\\nLine 7 [MINOR]: Variable name 'x' is not descriptive.\\nLine 12 [MAJOR]: NullPointerException risk — object not checked before use.",
  "suggestion": "Line 3: Add semicolon → int x = 5;\\nLine 7: Rename 'x' to 'counter' for clarity.\\nLine 12: Add null check before using the object.",
  "corrected_code": "// Complete corrected version of the code here"
}

If NO errors found use:
{
  "errors_found": false,
  "error_count": 0,
  "severity": "NONE",
  "result": "No errors found. Code looks correct and follows good practices.",
  "suggestion": "Your code looks good! Optional: consider adding comments for clarity.",
  "corrected_code": ""
}`;
}


// ─────────────────────────────────────────────
// ANALYZE ROUTE — Main AI endpoint
// ─────────────────────────────────────────────
app.post("/analyze", async (req, res) => {
    const { language, code } = req.body;

    // Validation
    if (!language || language.trim() === "") {
        return res.status(400).json({ message: "Language is required." });
    }
    if (!code || code.trim() === "") {
        return res.status(400).json({ message: "Code is required." });
    }

    const lang = language.trim().toUpperCase();
    const trimmedCode = code.trim();

    console.log(`\n🔍 Analyzing ${lang} code (${trimmedCode.split('\n').length} lines)...`);

    try {
        // Build deep language-specific prompt
        const prompt = buildPrompt(lang, trimmedCode);

        // Call Groq API with LLaMA 3.3 70B
        const response = await groq.chat.completions.create({
            model: "llama-3.3-70b-versatile",
            messages: [
                {
                    role: "system",
                    content: "You are an expert code analyzer. Always respond with valid JSON only. Never include markdown formatting, code fences, or any text outside the JSON object."
                },
                {
                    role: "user",
                    content: prompt
                }
            ],
            temperature: 0.1,
            max_tokens: 2500,
            response_format: { type: "json_object" }
        });

        const rawText = response.choices[0].message.content;
        console.log(`✅ Groq responded successfully`);

        // Parse JSON
        let parsed;
        try {
            parsed = JSON.parse(rawText);
        } catch (parseErr) {
            const cleaned = rawText.replace(/```json|```/g, "").trim();
            parsed = JSON.parse(cleaned);
        }

        console.log(`📊 Found ${parsed.error_count || 0} error(s) — Severity: ${parsed.severity || "NONE"}`);

        return res.status(200).json({
            result:         parsed.result        || "No analysis available.",
            suggestion:     parsed.suggestion    || "No suggestions.",
            corrected_code: parsed.corrected_code || "",
            error_count:    parsed.error_count   || 0,
            severity:       parsed.severity      || "NONE",
            errors_found:   parsed.errors_found  || false
        });

    } catch (err) {
        console.error("❌ Groq API error:", err.message);

        // ── Smart fallback when Groq unavailable ──
        console.log("⚠️  Running fallback basic analysis...");

        let errors = [];
        let suggestions = [];
        const lines = trimmedCode.split("\n");

        if (lang === "PYTHON") {
            lines.forEach((line, i) => {
                const t = line.trim();
                const n = i + 1;
                if (/^(if |elif |else:|for |while |def |class |try:|except|finally:|with )/.test(t) && !t.endsWith(":") && !t.endsWith("\\")) {
                    errors.push(`Line ${n} [MAJOR]: Missing colon at end → '${t}'`);
                    suggestions.push(`Line ${n}: Add ':' at the end`);
                }
                if (/^print [^(]/.test(t)) {
                    errors.push(`Line ${n} [MAJOR]: print requires parentheses in Python 3`);
                    suggestions.push(`Line ${n}: Change to print(${t.slice(6)})`);
                }
            });
            const o = (trimmedCode.match(/\(/g)||[]).length;
            const c = (trimmedCode.match(/\)/g)||[]).length;
            if (o !== c) { errors.push(`[MAJOR]: Unmatched parentheses — ${o} '(' and ${c} ')'`); suggestions.push("Check all parentheses are paired"); }
        }

        else if (lang === "JAVA" || lang === "C") {
            lines.forEach((line, i) => {
                const t = line.trim();
                const n = i + 1;
                if (t.length > 0 && !t.startsWith("//") && !t.startsWith("*") && !t.startsWith("#") && !t.endsWith("{") && !t.endsWith("}") && !t.endsWith(";") && !t.startsWith("@") && !t.startsWith("import") && !t.startsWith("package") && t.includes(" ") && !/^(if|for|while|else|do|class|public|private|protected|void|int|return|switch|case)/.test(t)) {
                    errors.push(`Line ${n} [MAJOR]: Possibly missing semicolon → '${t}'`);
                    suggestions.push(`Line ${n}: Add ';' at the end`);
                }
                if (t.includes('== "') || t.includes('!= "')) {
                    errors.push(`Line ${n} [MAJOR]: Use .equals() for String comparison, not == or !=`);
                    suggestions.push(`Line ${n}: Replace '==' with '.equals()'`);
                }
            });
            const co = (trimmedCode.match(/\{/g)||[]).length;
            const cc = (trimmedCode.match(/\}/g)||[]).length;
            if (co !== cc) { errors.push(`[MAJOR]: Unmatched curly braces — ${co} '{' and ${cc} '}'`); suggestions.push("Count your opening and closing braces"); }
            if (lang === "C" && !trimmedCode.includes("#include")) {
                errors.push(`[MAJOR]: Missing #include directive`);
                suggestions.push("Add #include <stdio.h> at the top");
            }
        }

        else if (lang === "JAVASCRIPT") {
            const co = (trimmedCode.match(/\{/g)||[]).length;
            const cc = (trimmedCode.match(/\}/g)||[]).length;
            const po = (trimmedCode.match(/\(/g)||[]).length;
            const pc = (trimmedCode.match(/\)/g)||[]).length;
            if (co !== cc) { errors.push(`[MAJOR]: Unmatched curly braces — ${co} '{' and ${cc} '}'`); suggestions.push("Check all braces are paired"); }
            if (po !== pc) { errors.push(`[MAJOR]: Unmatched parentheses — ${po} '(' and ${pc} ')'`); suggestions.push("Check all parentheses are paired"); }
            lines.forEach((line, i) => {
                const t = line.trim();
                if (t.startsWith("var ")) { errors.push(`Line ${i+1} [MINOR]: Avoid 'var' — use 'const' or 'let'`); suggestions.push(`Line ${i+1}: Replace 'var' with 'const' or 'let'`); }
            });
        }

        else if (lang === "HTML") {
            if (!trimmedCode.includes("<!DOCTYPE")) { errors.push(`[MINOR]: Missing <!DOCTYPE html>`); suggestions.push("Add <!DOCTYPE html> as first line"); }
            if (!trimmedCode.toLowerCase().includes("<title>")) { errors.push(`[MINOR]: Missing <title> tag`); suggestions.push("Add <title>Page Title</title> inside <head>"); }
            if (/<img[^>]*>/.test(trimmedCode) && !/<img[^>]*alt/.test(trimmedCode)) { errors.push(`[MINOR]: <img> tag missing alt attribute`); suggestions.push("Add alt='description' to all img tags"); }
        }

        else if (lang === "SQL") {
            lines.forEach((line, i) => {
                const t = line.trim().toUpperCase();
                const n = i + 1;
                if ((t.startsWith("UPDATE") || t.startsWith("DELETE")) && !t.includes("WHERE")) {
                    errors.push(`Line ${n} [MAJOR]: UPDATE/DELETE without WHERE clause — will affect ALL rows!`);
                    suggestions.push(`Line ${n}: Add a WHERE clause to limit which rows are affected`);
                }
            });
            if (!trimmedCode.trim().endsWith(";")) { errors.push(`[MINOR]: SQL statement missing semicolon at end`); suggestions.push("Add ; at the end of your SQL statement"); }
        }

        else if (lang === "PHP") {
            if (!trimmedCode.includes("<?php") && !trimmedCode.includes("<?")) {
                errors.push(`[MAJOR]: Missing opening <?php tag`);
                suggestions.push("Add <?php at the very beginning of the file");
            }
            lines.forEach((line, i) => {
                const t = line.trim();
                const n = i + 1;
                if (t.length > 0 && !t.startsWith("//") && !t.startsWith("#") && !t.startsWith("<?") && !t.startsWith("?>") && !t.endsWith("{") && !t.endsWith("}") && !t.endsWith(";") && t.includes(" ")) {
                    if (/\$\w+/.test(t) && !t.endsWith(";")) {
                        errors.push(`Line ${n} [MAJOR]: Possibly missing semicolon → '${t}'`);
                        suggestions.push(`Line ${n}: Add ';' at the end`);
                    }
                }
            });
        }

        const result = errors.length > 0
            ? `Found ${errors.length} issue(s) [Basic analysis — AI unavailable]\n\n` + errors.join("\n")
            : "No obvious errors found. (Basic analysis — connect Groq API for deeper AI analysis)";

        const suggestion = suggestions.length > 0
            ? suggestions.join("\n")
            : "Code looks good at basic level.";

        return res.status(200).json({
            result,
            suggestion,
            corrected_code: "",
            error_count:  errors.length,
            severity:     errors.length > 3 ? "HIGH" : errors.length > 0 ? "MEDIUM" : "NONE",
            errors_found: errors.length > 0
        });
    }
});


// ─────────────────────────────────────────────
// START SERVER
// ─────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`\n🚀 Smart Code Debugger running at http://localhost:${PORT}`);
    console.log(`🤖 AI Engine: Groq LLaMA 3.3 70B`);
    console.log(`📋 Languages: Java, Python, JavaScript, C/C++, HTML, SQL, PHP`);
    console.log(`🔒 No database, no login — pure analysis\n`);
});