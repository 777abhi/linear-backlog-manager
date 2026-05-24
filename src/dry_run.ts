import { parseLocalChanges } from "./parser";

function runDryRun() {
  console.log("\n🔍 Analyzing local changes against synced cache (Dry Run)...");
  try {
    const changes = parseLocalChanges();

    if (changes.length === 0) {
      console.log("✨ No local modifications found. Everything is in sync with Linear!");
      return;
    }

    console.log(`📝 Found ${changes.length} modified issue(s) ready to push:\n`);

    // Group changes by file path (which corresponds to projects)
    const grouped: { [project: string]: typeof changes } = {};
    for (const item of changes) {
      const parts = item.filepath.split("/");
      const project = parts.length > 2 ? parts[2] : "No Project";
      if (!grouped[project]) grouped[project] = [];
      grouped[project].push(item);
    }

    for (const project of Object.keys(grouped)) {
      console.log(`📁 Project: ${project.toUpperCase()}`);
      console.log("==================================================");
      
      for (const item of grouped[project]) {
        console.log(`👉 Issue: [${item.key}] - File: ${item.filepath}`);
        const changedFields = Object.keys(item.changes);
        
        for (const field of changedFields) {
          const fromVal = (item.original as any)[
            field === "stateId" ? "status" : field === "assigneeId" ? "assignee" : field
          ];
          const toVal = (item.updated as any)[
            field === "stateId" ? "status" : field === "assigneeId" ? "assignee" : field
          ];
          console.log(
            `   └─ ${field.padEnd(12)}: ${JSON.stringify(fromVal)} ➡️  \x1b[32m${JSON.stringify(toVal)}\x1b[0m`
          );
        }
        console.log();
      }
    }

    console.log(`🏁 Dry run complete. Run 'npm run push' to execute these ${changes.length} updates in Linear.\n`);
  } catch (error: any) {
    console.error(`❌ Dry run failed: ${error.message}`);
    process.exit(1);
  }
}

runDryRun();
