import type { Timestamp } from 'firebase/firestore';

export type PanelTab = 'list' | 'open_ver' | 'leaderboard' | 'profile' | 'admin';

export type ListTier = 'all' | 'main' | 'extended' | 'legacy';

export type RecordStatus = 'pending' | 'approved' | 'rejected';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  discordHandle: string;
  discordHandleKey: string;
  gdUsername: string;
  bio: string;
  youtubeUrl?: string;
  title?: string;
  titleColor?: string;
  points: number;
  completionsCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  photoURL: string;
  discordHandle: string;
  gdUsername: string;
  bio: string;
  youtubeUrl?: string;
  title?: string;
  titleColor?: string;
  points: number;
  completionsCount: number;
  isPublic: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ListLevel {
  id: string;
  position: number;
  name: string;
  creator: string;
  verifier: string;
  gdLevelId: string;
  videoUrl: string;
  showcaseUrl: string;
  tier: 'main' | 'extended' | 'legacy';
  points: number;
  lengthSeconds: number;
  hasEndArt: boolean;
  endArtSafe: boolean;
  isPublished: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CompletionRecord {
  id: string;
  uid: string;
  playerName: string;
  discordHandle: string;
  levelId: string;
  levelName: string;
  levelPoints: number;
  videoUrl: string;
  enjoyment: number;
  suggestedPosition: number;
  proofChecklistConfirmed: boolean;
  notes: string;
  status: RecordStatus;
  reviewerNote: string;
  reviewedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface LevelSubmission {
  id: string;
  uid: string;
  submitterName: string;
  discordHandle: string;
  category?: 'main' | 'open_ver';
  name: string;
  creator: string;
  verifier: string;
  gdLevelId: string;
  suggestedPosition: number;
  showcaseUrl: string;
  verificationUrl: string;
  lengthSeconds: number;
  hasEndArt: boolean;
  endArtSafe: boolean;
  status: RecordStatus;
  reviewerNote: string;
  reviewedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type NotificationScope = 'global' | 'personal';

export type NotificationKind =
  | 'level_added'
  | 'level_deleted'
  | 'submission_approved'
  | 'submission_rejected'
  | 'submission_deleted'
  | 'record_approved'
  | 'record_rejected'
  | 'announcement';

export interface AppNotification {
  id: string;
  scope: NotificationScope;
  recipientUid: string;
  kind: NotificationKind;
  title: string;
  body: string;
  read: boolean;
  createdBy: string;
  createdAt?: Timestamp;
}

export interface OpenVerification {
  id: string;
  name: string;
  gdLevelId: string;
  creator: string;
  isOpen?: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}
