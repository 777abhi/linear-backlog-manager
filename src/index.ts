import { fetchBacklogData, updateIssueInLinear, createIssueRelation } from "./linear";
import { writeBacklogToFiles, parseLocalChanges, updateSyncCache } from "./parser";
import { runBacklogRecommendations } from "./recommend";
import * as fs from "fs";
import * as path from "path";

async function runPull() {
  console.log("\n🔄 Fetching projects and issues from Linear...");
  try {
    const data = await fetchBacklogData();
    console.log(`✅ Loaded ${data.projects.length} projects and ${data.issues.length} issues.`);
    
    console.log("📂 Writing backlog files to local workspace...");
    writeBacklogToFiles(data);
    console.log("🏁 Sync complete! You can find the issues in the 'backlog/' directory.\n");
  } catch (error: any) {
    console.error(`❌ Sync failed: ${error.message}`);
    process.exit(1);
  }
}

async function runPush() {
  console.log("\n🔍 Checking for local modifications in 'backlog/'...");
  try {
    const changes = parseLocalChanges();
    
    if (changes.length === 0) {
      console.log("✨ No local modifications found. Your backlog is in sync with Linear!\n");
      return;
    }

    console.log(`📝 Found ${changes.length} modified issue(s):\n`);

    for (const item of changes) {
      console.log(`👉 Issue: [${item.key}] (${item.filepath})`);
      const changedFields = Object.keys(item.changes);
      
      for (const field of changedFields) {
        const fromVal = (item.original as any)[field === "stateId" ? "status" : field === "assigneeId" ? "assignee" : field];
        const toVal = (item.updated as any)[field === "stateId" ? "status" : field === "assigneeId" ? "assignee" : field];
        console.log(`   └─ Change: ${field} -> ${JSON.stringify(fromVal)} ➡️  ${JSON.stringify(toVal)}`);
      }
    }

    console.log("\n🚀 Pushing changes to Linear...");
    
    // Read synced cache to map duplicateOf keys to UUIDs
    const syncedFileContent = fs.readFileSync(path.join(process.cwd(), "backlog", ".synced.json"), "utf8");
    const syncedCache = JSON.parse(syncedFileContent);
    
    for (const item of changes) {
      process.stdout.write(`   Syncing [${item.key}]... `);
      
      // If issue has a duplicateOf key, create the relation first
      if (item.duplicateOf) {
        const relatedIssue = Object.values(syncedCache).find((iss: any) => iss.key === item.duplicateOf) as any;
        if (relatedIssue) {
          try {
            await createIssueRelation(item.id, relatedIssue.id, "duplicate");
          } catch (e: any) {
            // Ignore error if relation already exists
            const errMsg = e.message || "";
            if (!errMsg.includes("already exists") && !errMsg.includes("already") && !errMsg.includes("Relation")) {
              throw e;
            }
          }
        }
      }

      await updateIssueInLinear(item.id, item.changes);
      
      // Update our local sync cache
      updateSyncCache(item.id, {
        title: item.updated.title,
        status: item.updated.status,
        priority: item.updated.priority,
        assignee: item.updated.assignee,
        description: item.updated.description,
      });
      
      console.log("Done! ✅");
    }

    console.log("\n🎉 All changes synced successfully to Linear!\n");
  } catch (error: any) {
    console.error(`❌ Push failed: ${error.message}`);
    process.exit(1);
  }
}

function printHelp() {
  console.log(`
Linear Backlog Sync Tool CLI
============================
Usage:
  npm run pull         Fetch all issues/projects from Linear to local files
  npm run recommend    Generate refinement recommendations on local files
  npm run push         Push local modifications back to Linear
  `);
}

async function main() {
  const command = process.argv[2];

  switch (command) {
    case "pull":
      await runPull();
      break;
    case "push":
      await runPush();
      break;
    case "recommend":
      runBacklogRecommendations();
      break;
    case "help":
    case "-h":
    case "--help":
    default:
      printHelp();
      break;
  }
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
