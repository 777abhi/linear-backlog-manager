import { LinearClient } from "@linear/sdk";
import * as dotenv from "dotenv";

// Load environment variables
dotenv.config();

let clientInstance: LinearClient | null = null;

export function getLinearClient(): LinearClient {
  if (clientInstance) {
    return clientInstance;
  }

  const apiKey = process.env.LINEAR_API_KEY;
  if (!apiKey) {
    throw new Error(
      "LINEAR_API_KEY is not defined in the environment. Please configure it in your .env file."
    );
  }

  clientInstance = new LinearClient({ apiKey });
  return clientInstance;
}

export interface LinearBacklogData {
  projects: any[];
  issues: any[];
  states: any[];
  users: any[];
  labels: any[];
}

export async function fetchBacklogData(): Promise<LinearBacklogData> {
  const client = getLinearClient();

  // Fetch projects
  const projectsConnection = await client.projects();
  const projects = projectsConnection.nodes;

  // Fetch active workflow states
  const statesConnection = await client.workflowStates();
  const states = statesConnection.nodes;

  // Fetch users in organization
  const usersConnection = await client.users();
  const users = usersConnection.nodes;

  // Fetch labels
  const labelsConnection = await client.issueLabels();
  const labels = labelsConnection.nodes;

  // Fetch all issues
  // Note: Linear API might paginate issues if there are many.
  // We'll fetch the first 250 issues.
  const issuesConnection = await client.issues({ first: 250 });
  const rawIssues = issuesConnection.nodes;

  // Resolve issues properties (like project, state, assignee, labels)
  const issues = await Promise.all(
    rawIssues.map(async (issue) => {
      const project = await issue.project;
      const state = await issue.state;
      const assignee = await issue.assignee;
      const labelsConn = await issue.labels();
      
      return {
        id: issue.id,
        identifier: issue.identifier, // e.g. "ENG-12"
        title: issue.title,
        description: issue.description || "",
        priority: issue.priority, // 0 (none), 1 (urgent), 2 (high), 3 (normal), 4 (low)
        priorityLabel: issue.priorityLabel,
        project: project ? { id: project.id, name: project.name } : null,
        state: state ? { id: state.id, name: state.name, type: state.type } : null,
        assignee: assignee ? { id: assignee.id, name: assignee.name, email: assignee.email } : null,
        labels: labelsConn.nodes.map(l => ({ id: l.id, name: l.name }))
      };
    })
  );

  return {
    projects,
    issues,
    states,
    users,
    labels
  };
}

export async function updateIssueInLinear(
  issueId: string,
  fields: {
    title?: string;
    description?: string;
    stateId?: string;
    priority?: number;
    assigneeId?: string | null;
  }
) {
  const client = getLinearClient();
  
  // Format update input
  const input: any = {};
  if (fields.title !== undefined) input.title = fields.title;
  if (fields.description !== undefined) input.description = fields.description;
  if (fields.stateId !== undefined) input.stateId = fields.stateId;
  if (fields.priority !== undefined) input.priority = fields.priority;
  
  // Handle assigneeId modification or unassignment
  if (fields.assigneeId !== undefined) {
    input.assigneeId = fields.assigneeId; // null will unassign
  }

  const updateResult = await client.updateIssue(issueId, input);
  
  if (!updateResult.success) {
    throw new Error(`Failed to update issue ${issueId} in Linear.`);
  }

  return updateResult.issue;
}

export async function createIssueRelation(
  issueId: string,
  relatedIssueId: string,
  type: string
) {
  const client = getLinearClient();
  const result = await client.createIssueRelation({
    issueId,
    relatedIssueId,
    type: type as any,
  });
  return result;
}
