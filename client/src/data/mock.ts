/**
 * Mock data used ONLY during Phase 2 so the Dashboard and Meeting Room shell
 * can be visually reviewed before Socket.IO, MongoDB, and WebRTC are wired in.
 */

export interface MockMeeting {
  code: string;
  title: string;
  timeLabel: string;
  participantsCount: number;
  hostName: string;
  status: 'upcoming' | 'recent';
}

export interface MockParticipant {
  id: string;
  name: string;
  isHost: boolean;
  isMicOn: boolean;
  isCameraOn: boolean;
  isSpeaking?: boolean;
  handRaised?: boolean;
  avatarColor: string;
}

export interface MockChatMessage {
  id: string;
  sender: string;
  text: string;
  time: string;
  isSelf?: boolean;
}

export interface MockSharedFile {
  id: string;
  name: string;
  sizeLabel: string;
  sender: string;
  status: 'received' | 'sending';
  progress: number;
}

export const MOCK_MEETINGS: MockMeeting[] = [
  {
    code: 'fern-418-cove',
    title: 'Weekly Product & Design Sync',
    timeLabel: 'Today · 10:30 AM',
    participantsCount: 4,
    hostName: 'You',
    status: 'upcoming',
  },
  {
    code: 'sage-209-elm',
    title: 'WebRTC Architecture Walkthrough',
    timeLabel: 'Today · 2:00 PM',
    participantsCount: 5,
    hostName: 'Maya Patel',
    status: 'upcoming',
  },
  {
    code: 'oak-774-vale',
    title: 'Sprint 14 Retrospective',
    timeLabel: 'Yesterday · 4:15 PM',
    participantsCount: 6,
    hostName: 'You',
    status: 'recent',
  },
];

export const MOCK_PARTICIPANTS: MockParticipant[] = [
  {
    id: 'p-maya',
    name: 'Maya Patel',
    isHost: false,
    isMicOn: true,
    isCameraOn: false,
    isSpeaking: true,
    avatarColor: '#2a6f5e',
  },
  {
    id: 'p-liam',
    name: 'Liam O’Connor',
    isHost: false,
    isMicOn: false,
    isCameraOn: false,
    avatarColor: '#3f5f73',
  },
  {
    id: 'p-hana',
    name: 'Hana Takahashi',
    isHost: false,
    isMicOn: true,
    isCameraOn: false,
    handRaised: true,
    avatarColor: '#8d5b3b',
  },
];

export const MOCK_MESSAGES: MockChatMessage[] = [
  {
    id: 'm1',
    sender: 'Maya Patel',
    text: 'Hey everyone! Audio sounds super crisp today.',
    time: '10:31',
  },
  {
    id: 'm2',
    sender: 'Hana Takahashi',
    text: 'Quick note: I will share the wireframe PDF over data channel once we wrap item 2.',
    time: '10:32',
  },
];

export const MOCK_FILES: MockSharedFile[] = [
  {
    id: 'f1',
    name: 'canopy-sprint-notes.pdf',
    sizeLabel: '1.4 MB',
    sender: 'Hana Takahashi',
    status: 'received',
    progress: 100,
  },
];
