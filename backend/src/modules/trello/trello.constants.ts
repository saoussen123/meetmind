// A board created by MeetMind gets these lists, in this order
export const TRELLO_DEFAULT_LISTS = [
  'Backlog',
  'To Do',
  'In Progress',
  'In Review',
  'Done',
] as const;

// The list of a new board where approved tasks become cards
export const TRELLO_TARGET_LIST = 'To Do';

export const BOARD_NAME_MAX_LENGTH = 100;

// A task with a due date but no time is due at this time, in this time zone
export { DEFAULT_TIMEZONE } from '../../common/dates';
export const DEFAULT_DUE_TIME = '09:00';
