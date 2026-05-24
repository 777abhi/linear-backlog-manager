import * as fs from "fs";
import * as path from "path";
import matter from "gray-matter";

const BACKLOG_DIR = path.join(process.cwd(), "backlog");

// Helper function to scan files recursively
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

export function runBacklogRecommendations() {
  if (!fs.existsSync(BACKLOG_DIR)) {
    console.error("❌ Backlog directory not found. Please run 'npm run pull' first.");
    return;
  }

  const files = getMarkdownFiles(BACKLOG_DIR);
  let updatedCount = 0;
  const report: string[] = [];

  console.log(`\n🧠 Analyzing ${files.length} issues for backlog refinement recommendations...`);

  for (const filepath of files) {
    const fileContent = fs.readFileSync(filepath, "utf8");
    let parsed: any;
    try {
      parsed = matter(fileContent);
    } catch (e) {
      continue;
    }

    const { data: frontmatter, content } = parsed;
    if (!frontmatter || !frontmatter.title || !frontmatter.key) {
      continue;
    }
    let modified = false;
    const recommendations: string[] = [];

    // 1. Recommend Priority
    if (!frontmatter.priority || frontmatter.priority === "No priority") {
      const lowerTitle = frontmatter.title.toLowerCase();
      const lowerContent = content.toLowerCase();
      let recommendedPriority = "Normal";

      if (
        lowerTitle.includes("critical") ||
        lowerTitle.includes("hotfix") ||
        lowerTitle.includes("security") ||
        lowerContent.includes("security vulnerability")
      ) {
        recommendedPriority = "Urgent";
      } else if (
        lowerTitle.includes("create") ||
        lowerTitle.includes("initialize") ||
        lowerTitle.includes("setup") ||
        lowerTitle.includes("skeleton") ||
        lowerTitle.includes("configure") ||
        lowerTitle.includes("database")
      ) {
        recommendedPriority = "High";
      } else if (
        lowerTitle.includes("document") ||
        lowerTitle.includes("readme") ||
        lowerTitle.includes("cleanup") ||
        lowerTitle.includes("optimize") ||
        lowerTitle.includes("refactor")
      ) {
        recommendedPriority = "Low";
      }

      frontmatter.priority = recommendedPriority;
      modified = true;
      recommendations.push(`Set priority to ${recommendedPriority} (inferred from title/body)`);
    }

    // 2. Recommend Labels
    const labels = new Set<string>(frontmatter.labels || []);
    const originalLabelCount = labels.size;
    const lowerTitle = frontmatter.title.toLowerCase();

    if (
      lowerTitle.includes("docker") ||
      lowerTitle.includes("kubernetes") ||
      lowerTitle.includes("aks") ||
      lowerTitle.includes("eks") ||
      lowerTitle.includes("flux") ||
      lowerTitle.includes("kustomiz") ||
      lowerTitle.includes("manifest")
    ) {
      labels.add("DevOps");
      labels.add("Infrastructure");
    }

    if (
      lowerTitle.includes("test") ||
      lowerTitle.includes("playwright") ||
      lowerTitle.includes("cucumber") ||
      lowerTitle.includes("gherkin") ||
      lowerTitle.includes("verify") ||
      lowerTitle.includes("bdd")
    ) {
      labels.add("Testing");
    }

    if (
      lowerTitle.includes("api") ||
      lowerTitle.includes("endpoint") ||
      lowerTitle.includes("db") ||
      lowerTitle.includes("database") ||
      lowerTitle.includes("service") ||
      lowerTitle.includes("persistence") ||
      lowerTitle.includes("contract")
    ) {
      labels.add("Backend");
    }

    if (labels.size > originalLabelCount) {
      frontmatter.labels = Array.from(labels);
      modified = true;
      recommendations.push(`Added labels: ${Array.from(labels).filter(l => !(frontmatter.labels || []).includes(l)).join(", ")}`);
    }

    // 3. Recommend Description structure (Acceptance Criteria)
    let newContent = content;
    if (
      !content.toLowerCase().includes("acceptance criteria") &&
      !content.toLowerCase().includes("ac:") &&
      !content.includes("* ") &&
      !content.includes("- ")
    ) {
      const suggestedAC = `
Acceptance criteria:
* Verify feature compiles and runs successfully
* Unit tests covering primary paths are implemented
* Code aligns with repository architecture guidelines
`;
      newContent = content.trim() + "\n\n" + suggestedAC;
      modified = true;
      recommendations.push("Appended default Acceptance Criteria structure");
    }

    if (modified) {
      const updatedFileContent = matter.stringify(newContent, frontmatter);
      fs.writeFileSync(filepath, updatedFileContent, "utf8");
      updatedCount++;
      report.push(`- [${frontmatter.key}] ${frontmatter.title} (${path.basename(filepath)}):\n  ${recommendations.map(r => `  └─ ${r}`).join("\n")}`);
    }
  }

  console.log(`✅ Recommendations applied. Updated ${updatedCount} issue files with recommendations.`);

  // Write a summary report
  const reportPath = path.join(BACKLOG_DIR, "refinement_recommendations_report.md");
  const reportContent = `# Backlog Refinement Recommendation Report

We analyzed ${files.length} issues in the backlog and applied smart recommendations to **${updatedCount}** issues.
You can view these changes as git diffs or check the issues directly in the IDE.

## Summary of Changes

${report.length > 0 ? report.join("\n") : "All issues are already well-refined and categorized!"}
`;
  fs.writeFileSync(reportPath, reportContent, "utf8");
  console.log(`📝 Summary report written to: ${path.relative(process.cwd(), reportPath)}\n`);
}
