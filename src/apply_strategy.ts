import * as fs from "fs";
import * as path from "path";
import matter from "gray-matter";

const BACKLOG_DIR = path.join(process.cwd(), "backlog");

// Strategy mappings for all issues
const STRATEGY_MAP: { [key: string]: { increment: string; dependsOn: string[]; isDuplicate?: boolean; duplicateOf?: string } } = {
  // Example entries:
  // "ENG-10": { increment: "Increment-1", dependsOn: [] },
  // "ENG-11": { increment: "Increment-1", dependsOn: ["ENG-10"] },
  // "ENG-12": { increment: "Duplicate", dependsOn: [], isDuplicate: true, duplicateOf: "ENG-11" }
};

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

function applyStrategy() {
  if (!fs.existsSync(BACKLOG_DIR)) {
    console.error("❌ Backlog folder does not exist.");
    return;
  }

  const files = getMarkdownFiles(BACKLOG_DIR);
  let updated = 0;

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

    if (STRATEGY_MAP[issueKey]) {
      const config = STRATEGY_MAP[issueKey];
      let modified = false;

      // 1. Mark as duplicate if needed
      if (config.isDuplicate) {
        if (frontmatter.status !== "Duplicate") {
          frontmatter.status = "Duplicate";
          modified = true;
        }
        if (config.duplicateOf && frontmatter.duplicateOf !== config.duplicateOf) {
          frontmatter.duplicateOf = config.duplicateOf;
          modified = true;
        }
      }

      // 2. Add increment metadata to frontmatter
      if (frontmatter.increment !== config.increment) {
        frontmatter.increment = config.increment;
        modified = true;
      }

      // 3. Add dependsOn metadata to frontmatter
      if (JSON.stringify(frontmatter.dependsOn) !== JSON.stringify(config.dependsOn)) {
        frontmatter.dependsOn = config.dependsOn;
        modified = true;
      }

      if (modified) {
        const newFileContent = matter.stringify(content, frontmatter);
        fs.writeFileSync(filepath, newFileContent, "utf8");
        updated++;
      }
    }
  }

  console.log(`\n🎉 Backlog refinement strategy applied. Updated ${updated} files with dependency mappings and duplicate statuses.`);
}

applyStrategy();
