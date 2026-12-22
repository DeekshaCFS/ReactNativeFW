// src/api/checklist/checklistService.ts
// Task checklists (Android: FieldWeb/HandoverChecklist and "Select Checklist Templates" in Add Task).
import apiClient from '../apiClient';

export interface ChecklistTemplate {
  TemplateID: number;
  TemplateName: string;
  TemplateVersionID: number;
}

export interface AssignedChecklist {
  TaskChecklistID: number;
  TaskID: number;
  TemplateID: number;
  TemplateVersionID: number;
  TemplateName?: string;
  Description?: string;
  ChecklistStatus?: string;
  FieldWorkerUserID?: number;
  AssignedAt?: string;
  SubmittedAt?: string;
}

export interface ChecklistPayload {
  AnswersJson: string;
  SelectedOptionsJson: string;
  TableRowsJson: string;
  EngineerSignerName: string;
  EngineerSignatureBase64: string;
  CustomerSignerName: string;
  CustomerSignatureBase64: string;
}

export interface SubmitResult {
  Success?: boolean;
  Message?: string;
  ValidationErrors?: {FieldID?: number; SectionName?: string; FieldLabel?: string; Reason?: string}[];
}

const unwrap = (data: any): any => {
  const code = String(data?.Code ?? '').trim().toLowerCase();
  if (code && !['200', '204', '0', 'success', 'ok'].includes(code)) {
    throw new Error(data?.Message || `Code ${data.Code}`);
  }
  return data?.ResultData;
};

const get = async (url: string, params: Record<string, unknown>) =>
  unwrap((await apiClient.get(url, {params})).data);

const post = async (url: string, body: unknown) => unwrap((await apiClient.post(url, body)).data);

export const getChecklistTemplates = async (userId: number): Promise<ChecklistTemplate[]> => {
  const result = await get('Checklist/GetChecklistTemplates', {UserID: userId});
  const seen = new Set<number>();
  // One row per template version (Java: setTemplateList).
  return (Array.isArray(result) ? result : []).filter((item: ChecklistTemplate) => {
    if (!item || seen.has(item.TemplateVersionID)) return false;
    seen.add(item.TemplateVersionID);
    return true;
  });
};

export const getAssignedChecklists = async (taskId: number): Promise<AssignedChecklist[]> => {
  const result = await get('Checklist/GetAssignedTaskChecklists', {taskID: taskId});
  if (Array.isArray(result)) return result;
  return Array.isArray(result?.Checklists) ? result.Checklists : [];
};

export const getChecklistTemplateDetails = (templateId: number, userId: number) =>
  get('Checklist/GetChecklistTemplateDetails', {templateID: templateId, userID: userId});

/** Status and saved answers of one checklist of a task. */
export const getTaskChecklist = (taskId: number, templateId: number, userId: number) =>
  get('Checklist/GetTaskChecklist', {taskID: taskId, templateID: templateId, userID: userId});

export const getTaskChecklistOverview = (taskId: number, userId: number) =>
  get('Checklist/GetTaskChecklistOverview', {taskID: taskId, userID: userId});

const findResponseId = (value: any, depth = 3): number => {
  if (typeof value === 'number') return value;
  if (!value || typeof value !== 'object' || depth < 0) return 0;
  for (const [key, child] of Object.entries(value)) {
    if (key.toLowerCase().endsWith('responseid') && Number(child) > 0) return Number(child);
  }
  for (const child of Object.values(value)) {
    if (child && typeof child === 'object') {
      const found = findResponseId(child, depth - 1);
      if (found > 0) return found;
    }
  }
  return 0;
};

/** Opens a checklist on the server; returns the ResponseID that draft and submit need. */
export const startTaskChecklist = async (taskId: number, templateId: number, userId: number) => {
  const responseId = findResponseId(
    await post('Checklist/StartTaskChecklist', {TaskID: taskId, TemplateID: templateId, UserID: userId}),
  );
  if (responseId <= 0) throw new Error('The server did not return a ResponseID.');
  return responseId;
};

export const saveChecklistDraft = (responseId: number, userId: number, data: ChecklistPayload) =>
  post('Checklist/SaveChecklistDraft', {ResponseID: responseId, UserID: userId, SavedBy: String(userId), ...data});

/** A response with Success=false carries validation errors, also when it arrives as HTTP 400. */
export const submitChecklist = async (
  responseId: number,
  userId: number,
  data: ChecklistPayload,
): Promise<SubmitResult> => {
  try {
    return (
      (await post('Checklist/SubmitChecklist', {
        ResponseID: responseId,
        UserID: userId,
        SubmittedBy: String(userId),
        ...data,
      })) ?? {}
    );
  } catch (error: any) {
    const result = error?.response?.data?.ResultData;
    if (result) return result;
    throw error;
  }
};
