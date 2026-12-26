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
    code: 'kpm-qzrt-vbn',
    title: 'Weekly Product & Design Sync',
    timeLabel: 'Today · 10:30 AM',
    participantsCount: 4,
    hostName: 'You',
    status: 'upcoming',
  },
  {
    code: 'hnt-wmdx-jkl',
    title: 'WebRTC Architecture Review',
    timeLabel: 'Today · 2:00 PM',
    participantsCount: 5,
    hostName: 'Maya Patel',
    status: 'upcoming',
  },
  {
    code: 'brf-cpys-qwe',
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
    avatarColor: '#1a73e8',
  },
  {
    id: 'p-liam',
    name: 'Liam O’Connor',
    isHost: false,
    isMicOn: false,
    isCameraOn: false,
    avatarColor: '#137333',
  },
  {
    id: 'p-hana',
    name: 'Hana Takahashi',
    isHost: false,
    isMicOn: true,
    isCameraOn: false,
    handRaised: true,
    avatarColor: '#c26401',
  },
];

export const MOCK_MESSAGES: MockChatMessage[] = [
  {
    id: 'm1',
    sender: 'Maya Patel',
    text: 'Hey everyone! Audio sounds super crisp today.',
    time: '10:31 AM',
  },
  {
    id: 'm2',
    sender: 'Hana Takahashi',
    text: 'I will share the wireframe PDF over peer-to-peer file sharing in a moment.',
    time: '10:32 AM',
  },
];

export const MOCK_FILES: MockSharedFile[] = [
  {
    id: 'f1',
    name: 'meeting-point-sprint-notes.pdf',
    sizeLabel: '1.4 MB',
    sender: 'Hana Takahashi',
    status: 'received',
    progress: 100,
  },
];
