# 🚀 Linear Backlog Sync & AI Refinement Tool

An elegant, developer-first, local-first utility to manage, refine, and restructure your Linear workspace projects and issues directly within your IDE using structured Markdown.

## Why Use This Utility?

- **IDE-Native Workflow**: Markdown files are faster, easier to search, and more comfortable to edit in your favorite editor (VS Code, Cursor, Neovim) than a complex web UI.
- **Version-Controlled Backlogs**: Track, review, and collaborate on backlog modifications (e.g., descriptions, priorities, labels) using standard Git diffs and Pull Requests before pushing changes live.
- **AI-Driven Refinement**: Automatically evaluate issues to infer missing priorities, add context-aware labels (DevOps, Testing, Backend), and append standard Acceptance Criteria formats.
- **Prerequisite Dependency Mapping**: Define prerequisites and increments directly inside YAML frontmatter to arrange tasks into logical, high-outcome progression sequences (DAGs).
- **Automated Duplicate Management**: Safely link and resolve duplicate tickets programmatically, satisfying Linear's strict relational integrity constraints automatically.

---

## Workflow Diagram

```
       ┌────────────────────────┐
       │  Linear Workspace API  │
       └───────────┬────────────┘
                   │
         npm run pull (Fetch)
                   │
                   ▼
       ┌────────────────────────┐
       │ Local Markdown Backlog │ ◄── [npm run recommend / strategy]
       │  (backlog/projects/)   │      (Infers priorities, ACs, dependency DAGs)
       └───────────┬────────────┘
                   │
         Manual IDE Refinements
                   │
                   ▼
       ┌────────────────────────┐
       │   npm run dry-run      │ (Inspected Git Diffs)
       └───────────┬────────────┘
                   │
         npm run push (Sync)
                   │
                   ▼
       ┌────────────────────────┐
       │  Linear Workspace API  │
       └────────────────────────┘
```

---

## Features & Frontmatter Schema

Each issue is saved locally under `backlog/projects/{projectName}/{issueKey}-{sanitizedTitle}.md` with YAML frontmatter:

```yaml
---
id: "issue-uuid-v4"             # Read-only (Linear API Identifier)
key: "ENG-101"                  # Read-only (Human-readable ticket ID)
title: "Create telemetry sidecar pod manifest"
status: "Backlog"               # Map directly to Linear States
priority: "High"                # Urgent, High, Normal, Low, No priority
assignee: "engineer@company.com"# Assignee email or name
labels:                         # List of tags (e.g., DevOps, Testing)
  - DevOps
  - Infrastructure
increment: "Increment-3"        # Custom Phase Tag for local tracking
dependsOn:                      # Prerequisites needed before picking this up
  - "ENG-98"
---
Create the manifest for the telemetry sidecar Pod...
```

---

## Getting Started

### 1. Prerequisites & Installation

Clone the repository and install the Node dependencies:

```bash
git clone https://github.com/yourusername/linear-backlog-management.git
cd linear-backlog-management
npm install
```

### 2. Configure Credentials

Create a `.env` file in the root directory (based on `.env.example`):

```bash
cp .env.example .env
```

Open `.env` and configure your Linear Personal API Key:

```env
# Generate yours at: https://linear.app/settings/api -> Personal API Keys
LINEAR_API_KEY=lin_api_yourPersonalApiKeyHere...
```

---

## CLI Command Reference

### `npm run pull`
Connects to Linear, fetches your projects, active workflow states, teams, and issues, and serializes them locally into structured folders under `backlog/`.

### `npm run recommend`
Runs the AI-assisted backlog refinement engine to scan local issues and apply:
- Priority estimations based on title/description keywords.
- Automatic tags (e.g., adding `DevOps` and `Infrastructure` for Kubernetes tickets).
- Structured Acceptance Criteria templates where missing.

### `npm run strategy`
Applies dependency relationships and reorders work into increments. It resolves duplicates and maps prerequisites based on your custom configuration in `src/apply_strategy.ts`.

### `npm run dry-run`
Compares your local Markdown files with the cached `backlog/.synced.json` state, printing colorized console outputs showing exactly what fields (e.g., title, priority, status) will change.

### `npm run push`
Pushes your local refinements back to Linear:
1. Resolves and creates **duplicate relations** first using the Linear relation API.
2. Updates and transitions issue states (e.g., moving duplicates into the `Duplicate` state).
3. Sequentially updates titles, priorities, assignees, and descriptions.

---

## Customizing the AI & Strategy Engines

This utility is designed to be easily extensible for your project needs:
- **Refinement Rules**: Modify [src/recommend.ts](file:///Users/abhinavsharma/linear-backlog-management/src/recommend.ts) to define custom keyword mapping rules for priorities, tags, or description formatting.
- **Dependency Paths**: Edit [src/apply_strategy.ts](file:///Users/abhinavsharma/linear-backlog-management/src/apply_strategy.ts) to map dependencies (`dependsOn`) and build increments (`increment`) for your specific tickets.
