import * as fs from "fs";
import * as path from "path";
import matter from "gray-matter";
import { LinearBacklogData } from "./linear";

const BACKLOG_DIR = path.join(process.cwd(), "backlog");
const META_FILE = path.join(BACKLOG_DIR, ".meta.json");
const SYNCED_FILE = path.join(BACKLOG_DIR, ".synced.json");

export function sanitizeFilename(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .substring(0, 50); // limit length
}

// Map priority values to labels
const PRIORITY_MAP: { [key: number]: string } = {
  0: "No priority",
  1: "Urgent",
  2: "High",
  3: "Normal",
  4: "Low",
};

const REVERSE_PRIORITY_MAP: { [key: string]: number } = {
  "no priority": 0,
  "urgent": 1,
  "high": 2,
  "normal": 3,
  "low": 4,
};

export function writeBacklogToFiles(data: LinearBacklogData) {
  // Ensure backlog directory exists
  if (!fs.existsSync(BACKLOG_DIR)) {
    fs.mkdirSync(BACKLOG_DIR, { recursive: true });
  }

  // Create clean projects directories
  const projectsDir = path.join(BACKLOG_DIR, "projects");
  const noProjectDir = path.join(BACKLOG_DIR, "no-project");
  
  if (fs.existsSync(projectsDir)) {
    fs.rmSync(projectsDir, { recursive: true, force: true });
  }
  if (fs.existsSync(noProjectDir)) {
    fs.rmSync(noProjectDir, { recursive: true, force: true });
  }
  
  fs.mkdirSync(projectsDir, { recursive: true });
  fs.mkdirSync(noProjectDir, { recursive: true });

  // 1. Write metadata map
  const metaMap = {
    states: data.states.reduce((acc: any, s: any) => {
      acc[s.name] = s.id;
      return acc;
    }, {}),
    users: data.users.reduce((acc: any, u: any) => {
      acc[u.email] = u.id;
      acc[u.name] = u.id;
      return acc;
    }, {}),
    priorities: REVERSE_PRIORITY_MAP,
  };

  fs.writeFileSync(META_FILE, JSON.stringify(metaMap, null, 2), "utf8");

  // Keep track of syncing cache
  const syncCache: { [key: string]: any } = {};

  // 2. Write each issue as markdown file
  for (const issue of data.issues) {
    const projectFolder = issue.project
      ? path.join(projectsDir, sanitizeFilename(issue.project.name))
      : noProjectDir;

    if (!fs.existsSync(projectFolder)) {
      fs.mkdirSync(projectFolder, { recursive: true });
    }

    const cleanTitle = sanitizeFilename(issue.title);
    const filename = `${issue.identifier}-${cleanTitle}.md`;
    const filepath = path.join(projectFolder, filename);

    const priorityLabel = PRIORITY_MAP[issue.priority] || "No priority";
    const assigneeVal = issue.assignee ? issue.assignee.email : "";

    // Save sync cache state
    syncCache[issue.id] = {
      id: issue.id,
      key: issue.identifier,
      title: issue.title,
      status: issue.state ? issue.state.name : "",
      priority: priorityLabel,
      assignee: assigneeVal,
      description: issue.description || "",
      filepath: path.relative(process.cwd(), filepath),
    };

    // Prepare frontmatter
    const frontmatter = {
      id: issue.id,
      key: issue.identifier,
      title: issue.title,
      status: issue.state ? issue.state.name : "Backlog",
      priority: priorityLabel,
      assignee: assigneeVal,
      labels: issue.labels.map((l: any) => l.name),
    };

    // Construct Markdown file content
    const content = matter.stringify(issue.description || "", frontmatter);
    fs.writeFileSync(filepath, content, "utf8");
  }

  // Save the sync cache
  fs.writeFileSync(SYNCED_FILE, JSON.stringify(syncCache, null, 2), "utf8");
}

export interface IssueChange {
  id: string;
  key: string;
  filepath: string;
  changes: {
    title?: string;
    description?: string;
    stateId?: string;
    priority?: number;
    assigneeId?: string | null;
  };
  original: any;
  updated: any;
  duplicateOf?: string;
}

export function parseLocalChanges(): IssueChange[] {
  if (!fs.existsSync(META_FILE) || !fs.existsSync(SYNCED_FILE)) {
    throw new Error(
      "Sync metadata or cache not found. Please run 'npm run pull' first to fetch the backlog."
    );
  }

  const meta = JSON.parse(fs.readFileSync(META_FILE, "utf8"));
  const synced = JSON.parse(fs.readFileSync(SYNCED_FILE, "utf8"));
  const changesList: IssueChange[] = [];

  // Helper function to scan files recursively
  function getMarkdownFiles(dir: string): string[] {
    let results: string[] = [];
    const list = fs.readdirSync(dir);
    list.forEach((file) => {
      const fullPath = path.join(dir, file);
      const stat = fs.statSync(fullPath);
      if (stat && stat.isDirectory()) {
        results = results.concat(getMarkdownFiles(fullPath));
      } else if (file.endsWith(".md")) {
        results.push(fullPath);
      }
    });
    return results;
  }

  if (!fs.existsSync(BACKLOG_DIR)) {
    return [];
  }

  const mdFiles = getMarkdownFiles(BACKLOG_DIR);

  for (const filepath of mdFiles) {
    const fileContent = fs.readFileSync(filepath, "utf8");
    let parsed: any;
    try {
      parsed = matter(fileContent);
    } catch (e) {
      console.warn(`[Warning] Failed to parse frontmatter of ${filepath}. Skipping.`);
      continue;
    }

    const { data: frontmatter, content: description } = parsed;
    const issueId = frontmatter.id;

    if (!issueId || !synced[issueId]) {
      // New local files or files without IDs are skipped, or we can handle creation later.
      // For backlog refinement, we primarily edit existing ones.
      continue;
    }

    const cachedIssue = synced[issueId];
    const changes: any = {};
    const normDescription = description.trim();
    const normCachedDescription = cachedIssue.description.trim();

    // Check title change
    if (frontmatter.title && frontmatter.title !== cachedIssue.title) {
      changes.title = frontmatter.title;
    }

    // Check description change
    if (normDescription !== normCachedDescription) {
      changes.description = normDescription;
    }

    // Check status change
    if (frontmatter.status && frontmatter.status !== cachedIssue.status) {
      const stateId = meta.states[frontmatter.status];
      if (stateId) {
        changes.stateId = stateId;
      } else {
        console.warn(
          `[Warning] Status '${frontmatter.status}' is not valid in Linear. Valid options: ${Object.keys(
            meta.states
          ).join(", ")}`
        );
      }
    }

    // Check priority change
    if (frontmatter.priority && frontmatter.priority !== cachedIssue.priority) {
      const priorityVal = meta.priorities[frontmatter.priority.toLowerCase()];
      if (priorityVal !== undefined) {
        changes.priority = priorityVal;
      } else {
        console.warn(
          `[Warning] Priority '${frontmatter.priority}' is not valid. Valid options: Urgent, High, Normal, Low, No priority`
        );
      }
    }

    // Check assignee change
    if (frontmatter.assignee !== undefined && frontmatter.assignee !== cachedIssue.assignee) {
      if (frontmatter.assignee === "") {
        changes.assigneeId = null; // Unassign
      } else {
        const assigneeId = meta.users[frontmatter.assignee];
        if (assigneeId) {
          changes.assigneeId = assigneeId;
        } else {
          console.warn(
            `[Warning] Assignee '${frontmatter.assignee}' not found in Linear team users.`
          );
        }
      }
    }

    if (Object.keys(changes).length > 0) {
      changesList.push({
        id: issueId,
        key: cachedIssue.key,
        filepath: path.relative(process.cwd(), filepath),
        changes,
        original: cachedIssue,
        updated: {
          title: frontmatter.title || cachedIssue.title,
          status: frontmatter.status || cachedIssue.status,
          priority: frontmatter.priority || cachedIssue.priority,
          assignee: frontmatter.assignee !== undefined ? frontmatter.assignee : cachedIssue.assignee,
          description: normDescription,
        },
        duplicateOf: frontmatter.duplicateOf,
      });
    }
  }

  return changesList;
}

export function updateSyncCache(issueId: string, updatedFields: any) {
  if (!fs.existsSync(SYNCED_FILE)) return;
  const synced = JSON.parse(fs.readFileSync(SYNCED_FILE, "utf8"));
  if (synced[issueId]) {
    synced[issueId] = {
      ...synced[issueId],
      ...updatedFields,
    };
    fs.writeFileSync(SYNCED_FILE, JSON.stringify(synced, null, 2), "utf8");
  }
}
