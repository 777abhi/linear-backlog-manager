import * as fs from "fs";
import * as path from "path";
import matter from "gray-matter";

const BACKLOG_DIR = path.join(process.cwd(), "backlog");

function getMarkdownFiles(dir: string): string[] {
  let results: string[] = [];
  const list = fs.readdirSync(dir);
  list.forEach((file) => {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) {
      results = results.concat(getMarkdownFiles(fullPath));
    } else if (file.endsWith(".md") && !file.startsWith(".")) {
      results.push(fullPath);
    }
  });
  return results;
}

const DONE_TICKETS: string[] = []; // Add keys of issues that should remain in "Done" status after rollback

export function rollbackBacklog() {
  if (!fs.existsSync(BACKLOG_DIR)) {
    console.error("❌ Backlog directory not found.");
    return;
  }

  const files = getMarkdownFiles(BACKLOG_DIR);
  let rolledBackCount = 0;

  console.log(`🔄 Rolling back ${files.length} issues to their original state...`);

  for (const filepath of files) {
    const fileContent = fs.readFileSync(filepath, "utf8");
    let parsed: any;
    try {
      parsed = matter(fileContent);
    } catch (e) {
      continue;
    }

    const { data: frontmatter, content } = parsed;
    const issueKey = frontmatter.key;

    // 1. Reset status (Done tickets stay Done, others become Backlog)
    if (DONE_TICKETS.includes(issueKey)) {
      frontmatter.status = "Done";
    } else {
      frontmatter.status = "Backlog";
    }

    // 2. Reset priority to "No priority"
    frontmatter.priority = "No priority";

    // 3. Remove injected metadata
    delete frontmatter.increment;
    delete frontmatter.dependsOn;
    delete frontmatter.duplicateOf;

    // 4. Remove labels recommended by AI (DevOps, Infrastructure, Testing, Backend)
    // If they were added by our script, we can clean them. Let's just reset labels to empty array
    // since all original issues had no labels (we saw labels: [] in the sample issues).
    frontmatter.labels = [];

    // 5. Strip the appended Acceptance Criteria template if present
    let cleanContent = content;
    const targetAC = "Verify feature compiles and runs successfully";
    if (content.includes(targetAC) && content.includes("Code aligns with repository architecture guidelines")) {
      const splitIndex = content.indexOf("Acceptance criteria:");
      if (splitIndex !== -1) {
        cleanContent = content.substring(0, splitIndex).trim();
      }
    }

    const newFileContent = matter.stringify(cleanContent, frontmatter);
    fs.writeFileSync(filepath, newFileContent, "utf8");
    rolledBackCount++;
  }

  console.log(`✅ Rolled back ${rolledBackCount} issues locally.\n`);
}

rollbackBacklog();
