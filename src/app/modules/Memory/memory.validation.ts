import { PrivacyEnum } from '@prisma/client';
import { z } from 'zod';

const createMemoryValidation = z.object({
  body: z.object({
    fullName: z.string().min(2).max(100),
    dateOfBirth: z.string(),
    dateOfDeath: z.string().optional(),
    bio: z.string().max(500).optional(),
    country: z.string().max(100).optional(),
    city: z.string().max(100).optional(),
    relation: z.string().max(100).optional(),
    privacy: z.nativeEnum(PrivacyEnum).optional(),
    // Accept either string or object for photoDescriptions
    photoDescriptions: z.union([
      z.string(),
      z.record(z.string(), z.string().nullable().optional())
    ]).optional(),
  }),
});

const updateMemoryValidation = z.object({
  body: z.object({
    fullName: z.string().min(2).max(100).optional(),
    dateOfBirth: z.string().optional(),
    dateOfDeath: z.string().optional(),
    bio: z.string().max(500).optional(),
    country: z.string().max(100).optional(),
    city: z.string().max(100).optional(),
    relation: z.string().max(100).optional(),
    privacy: z.nativeEnum(PrivacyEnum).optional(),
    photoDescriptions: z.union([
      z.string(),
      z.record(z.string(), z.string().nullable().optional())
    ]).optional(),
    photoDescriptionUpdates: z.union([
      z.string(),
      z.record(z.string(), z.string().nullable().optional())
    ]).optional(),
    deletedPhotos: z.union([
      z.string(),
      z.array(z.string())
    ]).optional(),
    deletedVideos: z.union([
      z.string(),
      z.array(z.string())
    ]).optional(),
  }),
});

export const MemoryValidation = {
  createMemoryValidation,
  updateMemoryValidation,
};