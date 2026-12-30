import type { Category, Priority, Role, Status, SuggestionStatus } from './api'
import { k } from './i18n'

export const CATEGORY: Record<Category, string> = {
  sanitation: k('Sanitation'), infrastructure: k('Infrastructure'), publicServices: k('Public Services'), utilities: k('Utilities'), transportation: k('Transportation'), other: k('Other'),
}
export const CAUSE: Record<Category, string> = {
  sanitation: k('Sanitation & Cleanliness'), infrastructure: k('Infrastructure Development'), publicServices: k('Public Services'), utilities: k('Utilities & Resources'),
  transportation: k('Transportation'), other: k('Other Social Causes'),
}
export const PRIORITY: Record<Priority, string> = { low: k('Low'), medium: k('Medium'), high: k('High'), urgent: k('Urgent') }
export const STATUS: Record<Status, string> = { pending: k('Pending'), inProgress: k('In Progress'), resolved: k('Resolved'), escalated: k('Escalated'), closed: k('Closed') }
export const SUGGESTION: Record<SuggestionStatus, string> = { active: k('Active'), review: k('Under Review'), implemented: k('Implemented'), rejected: k('Rejected') }
export const ROLE: Record<Role | 'system', string> = { citizen: k('Citizen'), officer: k('Authority'), admin: k('Administrator'), ngo: k('NGO'), system: k('Automatic') }

/** The history of a complaint. The status decides colour and icon. */
export const EVENT: Record<string, [string, Status]> = {
  created: [k('Complaint submitted'), 'pending'], started: [k('Work started'), 'inProgress'], resolved: [k('Marked as resolved'), 'resolved'], escalated: [k('Escalated to the administrator'), 'escalated'],
  closed: [k('Complaint closed'), 'closed'], reset: [k('Set back to pending'), 'pending'], transferred: [k('Sent to another department: {x}'), 'inProgress'], message: [k('Message'), 'inProgress'],
  accepted: [k('Accepted and rated {x} out of 5'), 'resolved'], reopened: [k('Sent back: not solved'), 'escalated'], withdrawn: [k('Withdrawn'), 'closed'],
}
export const NOTICE: Record<string, [string, string]> = {
  newComplaint: ['👤', k('New complaint for your department')], started: ['📝', k('Work has started')], resolved: ['✅', k('Marked as resolved. Please check')], closed: ['📝', k('Your complaint was closed')],
  reset: ['📝', k('Your complaint is waiting again')], message: ['📝', k('New message')], accepted: ['✅', k('The citizen accepted your work')], reopened: ['⚠️', k('The citizen sent it back')],
  escalated: ['⚠️', k('Complaint escalated')], suggestion: ['🔔', k('Your suggestion has a new status')], comment: ['🔔', k('New comment on your suggestion')], campaign: ['📢', k('News from a campaign')],
}
export const ERROR: Record<string, string> = {
  invalid: k('Please check what you entered.'), wrongLogin: k('Email, username or password is wrong.'), wrongCode: k('Email or recovery code is wrong.'), wrongPassword: k('The password is wrong.'),
  wrongLink: k('This link is no longer valid. Please ask for a new one.'), noMail: k('Email is not set up on this server yet.'), emailTaken: k('There is already an account with this email.'),
  usernameTaken: k('This username is already taken.'), passwordShort: k('The password needs at least 8 characters.'), passwordLong: k('The password is too long.'), disabled: k('This account has been switched off.'),
  tooMany: k('Too many attempts. Please wait a few minutes.'), signIn: k('Please sign in first.'), forbidden: k('You are not allowed to do this.'), notFound: k('Nothing was found here.'),
  changed: k('This has changed in the meantime. The page now shows the latest state.'), sayWhat: k('Please write a short message.'), fileType: k('This type of file is not supported.'),
  fileSize: k('This file is too large.'), fileCount: k('No more files can be added.'), dates: k('The end date must be after the start date.'), notInDemo: k('This is not available in the demo.'),
  lastAdmin: k('You are the only administrator, so this account cannot be deleted.'), notYourself: k('You cannot change your own role.'),
  server: k('Something went wrong. Please try again.'), offline: k('The site cannot be reached. Check your connection.'),
}
