import { aiRepository } from '../repositories/ai.repository'
import type { GenerateProductImageInput, TestConnectionInput } from '../types'

export const aiService = {
  getOrCreateSettings: () => aiRepository.getOrCreateSettings(),
  fetchSettings: (orgId: string) => aiRepository.fetchSettings(orgId),
  updateSettings: aiRepository.updateSettings,
  listGenerationJobs: (orgId: string, limit?: number) =>
    aiRepository.listGenerationJobs(orgId, limit),
  getGenerationJob: (jobId: string) => aiRepository.getGenerationJob(jobId),
  listCategoryPrompts: (orgId: string) => aiRepository.listCategoryPrompts(orgId),
  listModelReferences: (orgId: string) => aiRepository.listModelReferences(orgId),
  listDraftSessions: (orgId: string) => aiRepository.listDraftSessions(orgId),
  signedGeneratedImageUrl: (path: string) => aiRepository.signedGeneratedImageUrl(path),
  generateProductImage: (input: GenerateProductImageInput) =>
    aiRepository.generateProductImage(input),
  testConnection: (input?: TestConnectionInput) => aiRepository.testAiConnection(input),
  approveJob: (jobId: string) => aiRepository.approveJob(jobId),
  rejectJob: (jobId: string) => aiRepository.rejectJob(jobId),
  cancelJob: (jobId: string) => aiRepository.cancelJob(jobId),
  publishApprovedImage: aiRepository.publishApprovedImage,
}