/**
 * All answers of the Help Centre (task 10.7a), one place for the whole web app.
 *
 * Rules for writing here:
 * - Say only what the app really does today. When a screen, button name or rule changes, change the answer too.
 * - Short sentences and plain words. Name buttons exactly as they are on the screen, between **stars** (shown bold).
 * - The Shop's return and warranty rules are not repeated: `policy` shows the text of ShopPolicyTexts.
 */

import { REFUND_RULE } from '../services/fitness/refundRule';

export type HelpService = 'innovations' | 'education' | 'podcast' | 'shop' | 'fitness';

/** What a button under an answer does. App.tsx (HelpCentreHost) carries it out. */
export type HelpAction =
  | 'sign-in' | 'sign-up' | 'reset-password' | 'settings' | 'my-account'
  | 'courses' | 'my-courses' | 'verify' | 'term-dates'
  | 'shop' | 'my-orders' | 'podcast' | 'join-team' | 'innovations'
  | 'fitness' | 'my-fitness' | 'fitness-tests'
  | 'policy-privacy' | 'policy-terms' | 'policy-safeguarding';

export type HelpBlock =
  | { p: string }
  | { h: string }
  | { steps: string[] }
  | { list: string[] }
  | { note: string }
  | { table: { head: string[]; rows: string[][] } }
  | { policy: 'returns' | 'warranty' };

export interface HelpArticle {
  id: string;
  topic: HelpTopicId;
  title: string;
  /** One line under the title in lists. */
  summary: string;
  /** Other words people search with. */
  words?: string;
  body: HelpBlock[];
  actions?: { label: string; do: HelpAction }[];
  related?: string[];
}

export type HelpTopicId = 'account' | 'learning' | 'payments' | 'shop' | 'podcast' | 'family' | 'safety' | 'problems' | 'work' | 'fitness';

export interface HelpTopic {
  id: HelpTopicId;
  title: string;
  hint: string;
  /** Which administrators read a question about this topic (enquiries.service_id). */
  serviceId: string;
}

export const HELP_TOPICS: HelpTopic[] = [
  { id: 'account', title: 'Account and sign-in', hint: 'Join, password, profile, delete', serviceId: 'general' },
  { id: 'learning', title: 'Courses and learning', hint: 'Enrol, study, hand in, certificates', serviceId: 'sportech-education' },
  { id: 'shop', title: 'Shop orders and delivery', hint: 'Order, delivery, cancel, returns', serviceId: 'sportech-shop' },
  { id: 'payments', title: 'Payments and refunds', hint: 'How to pay, money back', serviceId: 'general' },
  { id: 'podcast', title: 'Podcast', hint: 'Listen, watch, ask, be a guest', serviceId: 'sportech-podcast' },
  { id: 'fitness', title: 'Fitness', hint: 'Programmes, training, tests, paying', serviceId: 'sportech-fitness' },
  { id: 'family', title: 'Parents and under 18', hint: 'Permission, My children', serviceId: 'general' },
  { id: 'problems', title: 'Something does not work', hint: 'Page, video, email, sign-in', serviceId: 'general' },
  { id: 'safety', title: 'Safety and privacy', hint: 'Your details, report a concern', serviceId: 'general' },
  { id: 'work', title: 'Teach or work with us', hint: 'Educators, team, partners', serviceId: 'general' },
];

export const HELP_ARTICLES: HelpArticle[] = [
  // ---------- Account ----------
  {
    id: 'what-is-sportech', topic: 'account', title: 'What can I do with Sportech?',
    summary: 'Education, Podcast and Shop with one account', words: 'about services academy start new begin',
    body: [
      { p: 'Sportech Innovations has three services. You use the same email address and password for all of them. You can look around in all of them. The first time you use another service or academy, we ask you to join it. That is free and takes one press.' },
      { list: [
        '**Sportech Education:** courses in four academies: Code, Athlete, Coach and Referees.',
        '**Sportech Podcast:** talks about sport and technology, to watch or listen to.',
        '**Sportech Shop:** sports gear, delivered to you or collected at a pickup point.',
      ] },
      { p: 'You can look around without an account. You need one to join a course, play an episode or place an order.' },
    ],
    actions: [{ label: 'Create an account', do: 'sign-up' }], related: ['create-account', 'join-course', 'place-order'],
  },
  {
    id: 'create-account', topic: 'account', title: 'Create an account',
    summary: 'What you need and how to join', words: 'register sign up join new get started email confirm verify',
    body: [
      { steps: [
        'Press **Join** or **Get started** at the top of the page.',
        'The sign-in form opens first. Press **Create an account**.',
        'Fill in your name, your email address and your date of birth.',
        'Choose a password (see the rules below) and press **Create account**.',
        'Open the email we send you and press the link in it. This shows that the address is yours.',
        'Sign in.',
      ] },
      { h: 'Rules for the password' },
      { list: ['At least 12 characters', 'A capital letter, a small letter, a number and a sign such as ! or #', 'Not your own name or a common word', 'Not a password that was stolen from another website. We check this for you, and ask you to choose another one'] },
      { note: 'Are you under 18? A parent or guardian must agree first. See “I am under 18. How do I join?”.' },
    ],
    actions: [{ label: 'Create an account', do: 'sign-up' }], related: ['no-email', 'under-18-join', 'sign-in-problem'],
  },
  {
    id: 'sign-in-problem', topic: 'account', title: 'I cannot sign in',
    summary: 'Wrong password, too many tries, unconfirmed email', words: 'login log in locked blocked password wrong google access',
    body: [
      { p: 'Try these in order:' },
      { steps: [
        'Check that the email address is the one you joined with, without a typing mistake.',
        'Press the eye in the password field to see what you typed.',
        'Confirm your email address, if you have not yet: open the email we sent when you joined and press its link.',
        'Choose a new password with **Forgot password?**.',
        'If the Google button does not work for you, use your email address and password.',
      ] },
      { note: 'After several wrong tries, signing in pauses for a short time, at most 15 minutes. Wait and then try again.' },
    ],
    actions: [{ label: 'Choose a new password', do: 'reset-password' }, { label: 'Sign in', do: 'sign-in' }], related: ['reset-password', 'no-email'],
  },
  {
    id: 'reset-password', topic: 'account', title: 'I forgot my password, or want to change it',
    summary: 'Get a link by email, or change it in your settings', words: 'reset forgotten new password change lost',
    body: [
      { h: 'You forgot it' },
      { steps: ['Press **Sign in**, then **Forgot password?**.', 'Write your email address. We send you a link.', 'Open the link and choose a new password. If the link no longer works, ask for a new one.'] },
      { h: 'You know it and want another one' },
      { steps: ['Open the menu with your picture or first letter, then **Profile and settings**.', 'Open **Security & 2FA**.', 'Under **Change Account Password**, write your current password and the new one.'] },
      { note: 'Sportech never asks for your password by phone, email or message.' },
    ],
    actions: [{ label: 'Choose a new password', do: 'reset-password' }, { label: 'Open settings', do: 'settings' }], related: ['sign-in-problem', 'no-email', 'two-step'],
  },
  {
    id: 'change-details', topic: 'account', title: 'Change my name, phone number or email address',
    summary: 'What you change yourself and what we change', words: 'profile edit update rename picture bio',
    body: [
      { steps: ['Open the menu with your picture or first letter, then **Profile and settings**.', 'Change your name, phone number or the text about you.', 'Press **Save Settings**.'] },
      { note: 'Your certificates show the name on your account. Check that it is right before you finish a course.' },
      { p: 'You cannot change your email address yourself. Write to us and give the old and the new address. If you can, send the message from the old address, so that we know it is you.' },
    ],
    actions: [{ label: 'Open settings', do: 'settings' }], related: ['certificate', 'delete-account'],
  },
  {
    id: 'two-step', topic: 'account', title: 'Protect my account with a code (2FA)',
    summary: 'A second step when you sign in', words: 'two factor authentication authenticator security otp code',
    body: [
      { p: 'With two-factor authentication you need your password and a code from an app on your phone, so a stolen password alone is not enough.' },
      { steps: ['Install an authenticator app, for example Google Authenticator.', 'Open **Profile and settings**, then **Security & 2FA**.', 'Follow the steps under **Two-Factor Authentication (2FA)**: scan the picture with the app and write the code it shows.'] },
      { note: 'Keep the app on your phone. If you lose the phone, write to us.' },
    ],
    actions: [{ label: 'Open settings', do: 'settings' }], related: ['reset-password', 'signed-out'],
  },
  {
    id: 'signed-out', topic: 'account', title: 'Why was I signed out?',
    summary: 'We sign you out when you are away for a while', words: 'session timeout logged out inactivity expired',
    body: [
      { p: 'To protect your account, we sign you out after 60 minutes without any activity (30 minutes for staff). Shortly before that you see a warning on the screen.' },
      { p: 'Sign in again to go on. Before you leave the page, finish what you are writing and send it.' },
    ],
    actions: [{ label: 'Sign in', do: 'sign-in' }], related: ['sign-in-problem'],
  },
  {
    id: 'emails-and-bell', topic: 'account', title: 'Which emails and notices do I get?',
    summary: 'The bell, order emails, course emails', words: 'notification bell alerts unsubscribe newsletter updates',
    body: [
      { p: 'The **bell** at the top shows news about your courses, your graded work and your orders.' },
      { p: 'We also email you when your order or course request arrives and when something changes, for example when an order is on its way or a course opens.' },
      { p: 'When you write to us through the website, you get a short email that we received your message. If you write more than once on the same day, you get it only the first time.' },
      { p: 'Shop news about new products is sent only if you subscribed at the bottom of the Shop. To stop it, write to us.' },
    ],
    related: ['no-email', 'order-status'],
  },
  {
    id: 'delete-account', topic: 'account', title: 'Delete my account',
    summary: 'This cannot be undone', words: 'remove close erase cancel account data',
    body: [
      { steps: ['Open **Profile and settings**, then **Security & 2FA**.', 'Under **Delete Account**, press **Request Deletion**.', 'If you like, tell us why you are leaving. You may leave these questions empty. We save the answer without your name.', 'Write your password and the word DELETE, then press **Permanently Delete My Account**.'] },
      { note: 'You cannot undo this. Download your certificates first, and wait until open orders have arrived.' },
      { p: 'For the account of your child, use **My children** instead.' },
    ],
    actions: [{ label: 'Open settings', do: 'settings' }], related: ['my-children', 'my-data'],
  },

  // ---------- Learning ----------
  {
    id: 'find-course', topic: 'learning', title: 'Find a course',
    summary: 'The search, and how to get good results', words: 'search look for course subject module spelling filter category level results suggestions',
    body: [
      { steps: ['Open **Sportech Education** and type in the field **Search courses**, or press the magnifying glass in the top bar.', 'Courses show while you type. Press one to open it.', 'Press **See all … results** to see every course that fits. The best one is first.'] },
      { list: ['You may make a small spelling mistake: “compter” finds computer courses.', 'Everyday words work too: “car repair” finds mechanics, “IT” finds Information and Communication Technology.', 'The search also looks at the modules of a course. Under the title you see why it was found.', 'Add a level to be more exact, for example “accounting diploma”.'] },
      { p: 'The search fields of the Shop, the Podcast, the news and the jobs understand small mistakes in the same way.' },
      { p: 'On the page with the results you can also choose a category, an education level, a sport and a level. If you see nothing, press **Clear all** and try one general word.' },
    ],
    actions: [{ label: 'See the courses', do: 'courses' }], related: ['join-course', 'free-trial'],
  },
  {
    id: 'join-course', topic: 'learning', title: 'Join a course',
    summary: 'Free and paid courses, whole or by module', words: 'enrol enroll start class study academy request unlock',
    body: [
      { steps: ['Open **Sportech Education** and choose an academy.', 'Open a course and read what it is about and **What you need**.', 'Sign in, if you have not yet.', 'Is it your first course in this academy? Then press **Join and continue** once. It is free, and you sign in the same way as before.', 'Free course: press **Enrol for free**. It opens at once.', 'Paid course: choose the whole course, or press **Pay per module** to start with the first module. A module comes with everything inside it.'] },
      { p: 'In a paid course you see what is inside after you are enrolled. If you pay module by module, you see the modules you have and the next one. The module after that shows once the next one is open.' },
      { p: 'After you send a request for a paid course, we confirm your payment with you. Then the course or the modules open, and you get an email.' },
      { p: 'Does the course say **Coming soon**? Then its lessons are not ready yet. You can read what it is about, and enrol as soon as the lessons are there.' },
      { p: 'You find your courses under **My courses**.' },
    ],
    actions: [{ label: 'See the courses', do: 'courses' }], related: ['free-trial', 'pay-course', 'course-locked'],
  },
  {
    id: 'free-trial', topic: 'learning', title: 'The free 7 days for new learners',
    summary: 'Try chosen paid courses without paying', words: 'trial free test period week',
    body: [
      { p: 'New learners can study some paid courses free for 7 days. If a course is part of this, you see the button **Start free trial** on its page.' },
      { list: ['Nothing is charged by itself when the days are over.', 'To keep the course, pay for it. It then stays open.', 'You get a certificate or transcript only after the course is paid.'] },
    ],
    actions: [{ label: 'See the courses', do: 'courses' }], related: ['pay-course', 'join-course', 'certificate'],
  },
  {
    id: 'course-locked', topic: 'learning', title: 'My course or module is locked',
    summary: 'Three reasons and what to do', words: 'closed cannot open unlock waiting payment confirm next module sub-module unit',
    body: [
      { list: [
        '**“Awaiting payment confirmation”:** we have your request but have not confirmed the payment yet. You get an email when it opens.',
        '**You paid for some modules:** you see those and the next one. Press **Unlock the next module** to add it. The modules after it show later, one by one.',
        '**The sub-module before is not finished:** you can start with any module you have, but the sub-modules inside it open in order. Finish the checklist of the sub-module before it and press **Complete sub-module**.',
      ] },
      { p: 'You paid and it is still locked? Write to us with the course name, the date you paid and the confirmation code of the payment.' },
    ],
    actions: [{ label: 'My courses', do: 'my-courses' }], related: ['pay-course', 'study-unit', 'charged-not-open'],
  },
  {
    id: 'study-unit', topic: 'learning', title: 'Study a module and mark it as finished',
    summary: 'Readings, PDF notes, videos, audio and tasks', words: 'pdf print download save offline large letters eyes contrast dyslexia blind lesson progress complete checklist learn material notes unit sub-module topic',
    body: [
      { steps: ['Open **My courses** and choose the course.', 'Open the **Topics** and read the notes of every sub-topic to the end. A note gets the mark **Read** by itself.', 'Watch or listen to the lectures and do the tasks of that sub-module.', 'When the checklist is done, press **Complete module** or **Complete sub-module**. The next sub-module of that module opens. You can go to another module at any time.'] },
      { h: 'Notes as a PDF' },
      { steps: ['Open the tab **PDF notes**. The notes stand there by topic, each with its number of pages and the time that most learners need to read it.', 'Choose one, or **The whole topic in one PDF**.', 'Read it to the end. That counts the same as reading the text of the note.'] },
      { p: '**Can I download the notes?** No. Notes, videos and other course content stay in the app, so that you always read the newest version. You can open them on any phone or computer where you sign in. Your certificates and transcripts are yours to download.' },
      { p: '**Is it hard to read?** Above every note, and in the PDF, choose **Large** letters, or a **Cream** or **Black** page. The app remembers your choice on this device.' },
      { p: '**Module assessment:** some modules have an assessment about everything in the module. It stands after the last sub-module and opens when you have completed all of them. You need it for your certificate.' },
      { p: 'Do you see **Content is coming soon**? Then the lesson is still being written, and you can complete it when it is there.' },
      { p: '**Study Material** is only for reading or watching; you hand in nothing. A task has the button **Submit Task**, a quiz has **Take Quiz**.' },
      { p: 'Exercises, the quiz and the assignment of a topic stand under its notes, below **Practise what you read** and **Show what you know**.' },
      { h: 'Three tries for a quiz' },
      { list: ['You have three tries, and your best result counts.', 'After a try you see which questions were wrong. Press **Try again** when you have read the notes again.', 'The right answers and the reasons show after the third try, or after full marks.'] },
      { p: 'A question about the content? Use **Ask Instructor** beside the material.' },
    ],
    actions: [{ label: 'My courses', do: 'my-courses' }], related: ['hand-in', 'course-locked', 'grades'],
  },
  {
    id: 'hand-in', topic: 'learning', title: 'Hand in an assignment',
    summary: 'File, link or text, and the largest file size', words: 'submit upload homework task file size too big large assignment quiz',
    body: [
      { steps: ['Open the module and press **Submit Task**.', 'Choose how you hand in: **Upload File**, **Share Link** or a written text.', 'Press the button to send it. You see a message when it has arrived.'] },
      { h: 'Good to know' },
      { list: ['A file can be up to 750 KB, for example PDF, Word, Excel or ZIP.', 'For a larger file, put it in Google Drive or OneDrive and use **Share Link**. Set the link so that anyone with the link can view it.', 'If your educator asks for changes, you see **Revision Requested**. Then you can hand in again.'] },
      { p: 'Hand in your own work, and say where you took something from.' },
    ],
    actions: [{ label: 'My courses', do: 'my-courses' }], related: ['grades', 'study-unit', 'own-work'],
  },
  {
    id: 'module-project', topic: 'learning', title: 'The project of a module',
    summary: 'Choose one of five projects, change it and hand it in', words: 'project choose pick real work practical five module 20 marks',
    body: [
      { p: 'Every module has five projects about real work, for example records for a shop. You choose one of them. It carries 20 of the 100 marks of the module.' },
      { steps: ['Open the course in **My courses**.', 'Under the module, open **Module project**.', 'Press **See the whole project** to read what you make and what you hand in.', 'Press **Choose this project**.', 'When your work is ready, press **Hand in my project**.'] },
      { h: 'Good to know' },
      { list: ['You can start on the first day of the module and work on the project while you study.', 'You can change your choice with **Choose another project** until you hand something in.', 'You need the project for the certificate of the module and of the course.', 'When you do not see a project, the five projects of that module are not ready yet.', 'After marking, you see your marks line by line, with a comment, under **Module project**. A project that comes up to one week late loses 2 marks.', 'In a module that is a project, such as ICT Project I, the project gives all 100 marks. Its notes show you the steps, and its checklists carry no marks. There, a late project loses 10 marks.'] },
    ],
    actions: [{ label: 'My courses', do: 'my-courses' }], related: ['hand-in', 'grades', 'own-work'],
  },
  {
    id: 'industrial-training', topic: 'learning', title: 'Industrial training (internship)',
    summary: 'The letter, the logbook, the report and the 100 marks', words: 'internship attachment field supervisor form logbook skills list print placement introductory letter recommendation report marks weeks',
    body: [
      { p: 'In industrial training you work in a real workplace for at least six weeks, about 240 hours. You find the place yourself, with a letter from Sportech. If you are under 18, your parent or guardian must agree first.' },
      { h: 'Your letter for the workplace' },
      { steps: ['Open the course in **My courses**, then **Module project** under Industrial Training.', 'Write the name and the town of the workplace, and choose the first day. We work out the last day, after six weeks.', 'Press **Get my introductory letter**, then **Download PDF**.', 'Print both pages and take them to the workplace. It answers on page 2, with a signature and a stamp.', 'Send a photo of page 2 to your educator before the first day.'] },
      { p: 'The letter shows your name, your course, the dates and the modules that you finished, but no marks. The workplace can scan its code to see that it is real. For another workplace, press **Letter for another workplace**. You can make 10 letters for each training. In the free days of a paid course you cannot get the letter yet.' },
      { h: 'Papers to print' },
      { p: 'When you have your letter, press **Papers to print** beside it. You find the form for your supervisor, your logbook with a page for each week, and the list of skills. Your name and the dates stand on them already. Choose a paper, then press **Download PDF**. Without a printer, copy the tables into an exercise book.' },
      { h: 'Who gives the 100 marks' },
      { table: { head: ['Part', 'Marks'], rows: [['Supervisor at the workplace: attendance, time, discipline and safety, initiative', '40'], ['Your educator at Sportech: work performance and practical skills', '45'], ['Your written report', '15']] } },
      { h: 'What you hand in' },
      { list: ['The form of your supervisor, signed and stamped.', 'Your logbook, signed every week.', 'Your report. The improvement that you chose under **Module project** is one chapter of it.'] },
      { p: 'You also talk with your educator twice, in the middle and at the end. When one of the three papers is missing, the training cannot be passed yet.' },
    ],
    actions: [{ label: 'My courses', do: 'my-courses' }], related: ['module-project', 'grades', 'own-work'],
  },
  {
    id: 'final-assessment', topic: 'learning', title: 'The final assessment of a module',
    summary: 'When it opens, how long it takes, and how to try again', words: 'exam final test paper retake two hours pass fail 60 marks',
    body: [
      { p: 'The final assessment is one paper about the whole module. It carries 60 of the 100 marks. You see it in the study room under the module, when its questions are ready.' },
      { h: 'Before you start' },
      { list: ['You need 16 of the 40 marks for coursework and project. The page shows how many you have.', 'Keep 2 hours free. The clock does not stop when you close the page.', 'There are 20 short questions with 1 mark each, and 4 longer ones with 10 marks each.'] },
      { steps: ['Open the course in **My courses**, then **Final assessment** under the module.', 'Tick that you are ready, and press **Start the final assessment**.', 'Answer the questions. Your answers are saved while you write.', 'Press **Hand in the paper**.', 'Explain two of your answers in a call with your educator, or send a video with **Send the link**.'] },
      { h: 'If you do not pass' },
      { list: ['You need 50% in the whole module. Below that you can take a new paper with other questions.', 'The examination of a module changes every year. A new paper has questions of the year that is in use.', 'Your better result counts.', 'After three results below 50%, your educator talks with you first and then opens a new try.', 'When you passed with less than 60%, you may try once more to improve.'] },
    ],
    actions: [{ label: 'My courses', do: 'my-courses' }], related: ['grades', 'module-project', 'own-work'],
  },
  {
    id: 'grades', topic: 'learning', title: 'My grades and feedback',
    summary: 'What A+ to F mean, the pass mark and why a grade is missing', words: 'marks score result gpa cgpa class pass fail retake feedback revision percent',
    body: [
      { p: 'Your educator marks your work. An administrator then checks the grade before you see it, so there can be some time between the two.' },
      { table: { head: ['Grade', 'Score'], rows: [['A+', '90 to 100%'], ['A', '80 to 89%'], ['B+', '75 to 79%'], ['B', '70 to 74%'], ['C+', '65 to 69%'], ['C', '60 to 64%'], ['D', '50 to 59%'], ['F', 'below 50%, not passed']] } },
      { p: 'Each grade gives points out of 5. Their average is your GPA; longer modules count more. The GPA of the whole course (CGPA) gives the class: First Class from 4.40, Second Class Upper Division from 3.60, Second Class Lower Division from 2.80, and Pass from 2.00.' },
      { h: 'Where you find them' },
      { steps: ['Open **My courses**.', 'Press **My marks** at the top.', 'With more than one course, choose the course.'] },
      { p: 'You see every module with its marks and its grade, the GPA of each semester, your CGPA and the class you are heading for. Under each module it says what is still to do. The comments of your educator stand with the work itself, under **My courses**.' },
    ],
    actions: [{ label: 'My courses', do: 'my-courses' }], related: ['hand-in', 'transcript', 'certificate'],
  },
  {
    id: 'certificate', topic: 'learning', title: 'Get my certificate',
    summary: 'For a whole course or for one module', words: 'module diploma completion award finish download pdf name',
    body: [
      { h: 'The certificate of a course' },
      { p: 'You get it when both are true:' },
      { list: ['You finished every module of the course and handed in every module assessment.', 'The course is free, or it is paid (not only on the free 7 days).'] },
      { steps: ['Check the name in **Profile and settings**. The certificate uses it.', 'Open **My courses**.', 'Press **View completion certificate** on the finished course and download it.'] },
      { p: 'It shows the class of your award and your CGPA, not your marks.' },
      { h: 'The certificate of one module' },
      { p: 'You can also ask for a certificate of a module, before the whole course is finished. Everything in that module must be complete: all its notes, readings, videos and tasks, and the module assessment if it has one.' },
      { steps: ['Open **My courses** and the study room of the course.', 'Under the finished module, press **Get module certificate**.', 'Download it. It shows your grade, and says that it is for one module, not for the whole course.'] },
      { h: 'Show it to others' },
      { list: ['**Add to LinkedIn** fills in the certificate form of LinkedIn for you.', '**Get digital badge** gives a picture with a signed proof inside. You can put it in a badge wallet that reads Open Badges.', 'The badge and LinkedIn are for adults only.'] },
      { note: 'After a certificate has been issued, we can no longer refund the course.' },
    ],
    actions: [{ label: 'My courses', do: 'my-courses' }], related: ['verify-certificate', 'transcript', 'change-details'],
  },
  {
    id: 'transcript', topic: 'learning', title: 'Get a transcript of my results',
    summary: 'At the end of the course, with your certificate', words: 'record results gpa partial full document',
    body: [
      { p: 'A transcript is one page. It lists every module of the course with its hours, grade and points (not your marks), the GPA of each semester, your CGPA and the class of the award. In the result of the course, longer modules count more. You get it at the end of the course, together with the certificate of that course.' },
      { steps: ['Finish every module of the course and hand in every module assessment.', 'Open **My courses**.', 'On the finished course, press **Full transcript (GPA)**.'] },
      { p: '**Who sees your grades:** someone who checks your document sees your name, the course and the date. They see the grades only when you tick **Show my grades when someone checks this document**. The marks of a child always stay private.' },
      { p: 'Do you need proof before that? Ask for the certificate of a module that you finished.' },
    ],
    actions: [{ label: 'My courses', do: 'my-courses' }], related: ['grades', 'certificate', 'verify-certificate'],
  },
  {
    id: 'verify-certificate', topic: 'learning', title: 'Check if a certificate is real',
    summary: 'For employers, clubs and federations', words: 'verify validate qr code genuine fake employer id number',
    body: [
      { p: 'Anyone can check a Sportech certificate, transcript or introductory letter, without an account.' },
      { steps: ['Scan the QR code on the document, or open the check page.', 'Write the number on the document. It starts with **SPT-**.', 'You see whose it is, for which course, and whether it is still valid.'] },
      { p: 'If the number is not found, check for a typing mistake. If it still is not found, write to us.' },
    ],
    actions: [{ label: 'Check a certificate', do: 'verify' }], related: ['certificate', 'transcript'],
  },
  {
    id: 'live-class', topic: 'learning', title: 'Join a live class',
    summary: 'Where to find it and how the waiting room works', words: 'live lecture online meeting zoom stream waiting room schedule',
    body: [
      { steps: ['Join the course that the live class belongs to.', 'Open **My courses**, then **Live lectures**.', 'Press **Join Live Lecture Now**. If it has not started yet, enter the waiting room; the class opens there by itself.'] },
      { p: 'You need a steady internet connection. Wi-Fi uses less of your mobile data.' },
    ],
    actions: [{ label: 'My courses', do: 'my-courses' }, { label: 'See term dates', do: 'term-dates' }], related: ['video-problem', 'join-course'],
  },
  {
    id: 'leave-course', topic: 'learning', title: 'Leave a course',
    summary: 'Unenrol, and come back later', words: 'unenrol unenroll quit stop drop cancel course',
    body: [
      { steps: ['Open **My courses** and find the course.', 'Press **Unenrol from course** and confirm.'] },
      { p: 'You can enrol again later. Leaving a course does not send your money back by itself: if you want a refund, ask for it within 7 days of paying.' },
    ],
    actions: [{ label: 'My courses', do: 'my-courses' }], related: ['refund-course'],
  },
  {
    id: 'own-work', topic: 'learning', title: 'Doing your own work',
    summary: 'Copying, sources and AI tools', words: 'plagiarism honour honor code integrity cheating ai chatgpt copy',
    body: [
      { list: ['Hand in work you did yourself.', 'If you use words, pictures or code from someone else, say where they come from.', 'If you used an AI tool, say so and check what it wrote.', 'Do not share quiz answers or do a test for someone else.'] },
      { p: 'If the rules are broken, a certificate can be taken back.' },
    ],
    actions: [{ label: 'Read the terms', do: 'policy-terms' }], related: ['hand-in', 'grades'],
  },

  // ---------- Shop ----------
  {
    id: 'place-order', topic: 'shop', title: 'Place an order',
    summary: 'From the product to the confirmation', words: 'buy purchase checkout bag cart shopping how to order',
    body: [
      { steps: ['Open the **Shop** and choose a product.', 'Choose the size or type, if there is one, and add it to your bag.', 'Open the bag at the top and go to the checkout. Sign in if we ask you to; your bag is kept.', 'Choose **Delivery to your door** or **Collect at a pickup point**.', 'Check your phone number, the address and the total, then place the order.'] },
      { p: 'You see an order number and get an email. Keep the number: we ask for it when you write to us.' },
      { note: 'Check the size and colour before you order. We do not take products back because of a wrong size.' },
    ],
    actions: [{ label: 'Open the Shop', do: 'shop' }], related: ['delivery', 'pay-order', 'order-status'],
  },
  {
    id: 'delivery', topic: 'shop', title: 'Delivery and pickup',
    summary: 'Where we deliver and what it costs', words: 'shipping courier fee cost price transport district kampala collect station time',
    body: [
      { h: 'Delivery to your door' },
      { p: 'Choose your district at the checkout. You see the delivery fee before you order.' },
      { h: 'Collect at a pickup point' },
      { p: 'Collecting is free. The checkout shows the pickup points that are open now. If it shows none, please choose delivery.' },
      { p: 'We email you when the order is on its way or ready to collect. Keep your phone on, because the courier may call you.' },
    ],
    actions: [{ label: 'My orders', do: 'my-orders' }], related: ['order-status', 'change-order', 'pay-order'],
  },
  {
    id: 'order-status', topic: 'shop', title: 'Where is my order?',
    summary: 'See the status and what it means', words: 'track tracking status dispatched delivered late missing waiting not arrived',
    body: [
      { p: 'Sign in and open **My orders**. There you see every order and its status:' },
      { table: { head: ['Status', 'What it means'], rows: [
        ['Pending', 'We have your order and still have to look at it. You can cancel it.'],
        ['Confirmed', 'We accepted your order.'],
        ['Processing', 'We are preparing it.'],
        ['Dispatched', 'It is on its way, or ready at the pickup point.'],
        ['Delivered', 'You have received it.'],
        ['Cancelled', 'The order was stopped.'],
      ] } },
      { p: 'Is it taking too long? Write to us with your order number.' },
    ],
    actions: [{ label: 'My orders', do: 'my-orders' }], related: ['delivery', 'change-order'],
  },
  {
    id: 'change-order', topic: 'shop', title: 'Cancel or change an order',
    summary: 'You can cancel until we start preparing it', words: 'cancel stop wrong address edit order size',
    body: [
      { steps: ['Open **My orders**.', 'Press **Cancel order** and confirm.'] },
      { p: 'The button is there while the status is **Pending**. If you already paid, you get all your money back.' },
      { p: 'You cannot change an order yourself. While it is pending, cancel it and order again. After that, write to us as soon as you can with your order number and what is wrong.' },
    ],
    actions: [{ label: 'My orders', do: 'my-orders' }], related: ['returns', 'order-status'],
  },
  {
    id: 'returns', topic: 'shop', title: 'Return & Refund Policy',
    summary: 'A faulty, wrong or broken product', words: 'return refund exchange money back damaged broken faulty wrong item size',
    body: [{ policy: 'returns' }], related: ['warranty', 'change-order'],
  },
  {
    id: 'warranty', topic: 'shop', title: 'Product Warranty',
    summary: 'Faults in how the product was made', words: 'guarantee fault defect repair broken',
    body: [{ policy: 'warranty' }], related: ['returns'],
  },
  {
    id: 'team-order', topic: 'shop', title: 'Order for a team, school or club',
    summary: 'Many pieces, names and numbers', words: 'bulk kits jersey wholesale academy group quote large',
    body: [
      { p: 'For a larger order, write to us before you order. Please tell us:' },
      { list: ['what you need and how many pieces;', 'the sizes and colours;', 'names or numbers to print, if you want them;', 'the date you need it and the district.'] },
      { p: 'We answer whether we can do it and what it costs.' },
    ],
    related: ['place-order', 'delivery'],
  },

  // ---------- Payments ----------
  {
    id: 'pay-order', topic: 'payments', title: 'Pay for a Shop order',
    summary: 'When it arrives, by cash or mobile money', words: 'payment cash on delivery mobile money mtn airtel card pesapal',
    body: [
      { p: 'You pay when you get your order: to the courier, or at the pickup point. You can use cash or mobile money.' },
      { p: 'When online payment is open, you also see a button to pay after ordering, with mobile money or a card through Pesapal.' },
      { note: 'Prices are in Uganda shillings (UGX). Before you order, the checkout shows the full total with delivery.' },
    ],
    actions: [{ label: 'My orders', do: 'my-orders' }], related: ['place-order', 'safe-payment', 'returns'],
  },
  {
    id: 'pay-course', topic: 'payments', title: 'Pay for a course',
    summary: 'Online, or another way with our team', words: 'payment fee price mobile money card pesapal module course cost',
    body: [
      { list: [
        '**Online:** when online payment is open, press the pay button on the course page. You pay with mobile money or a card through Pesapal, and the course opens when the payment is confirmed.',
        '**Another way:** press **Pay another way**. This sends a request and charges nothing. Our team agrees the payment with you, and the course opens when we have confirmed it.',
      ] },
      { p: 'You can also start with the first module with **Pay per module** and add the next one later.' },
    ],
    actions: [{ label: 'See the courses', do: 'courses' }], related: ['course-locked', 'refund-course', 'safe-payment'],
  },
  {
    id: 'charged-not-open', topic: 'payments', title: 'I paid, but it does not show',
    summary: 'Money taken, but the course or order is not paid', words: 'charged deducted payment failed pending missing twice double',
    body: [
      { steps: ['Wait a few minutes and open the page again. A payment can take a moment to arrive.', 'Look for the message or email of your mobile money, bank or Pesapal. It has a confirmation code.', 'Do not pay a second time.', 'Write to us with the code, the amount, the date, and the course name or order number.'] },
      { note: 'Never send us your PIN, password or full card number.' },
    ],
    related: ['course-locked', 'safe-payment'],
  },
  {
    id: 'refund-course', topic: 'payments', title: 'Get my money back for a course',
    summary: 'Within 7 days of paying', words: 'refund return money cancel course reimburse',
    body: [
      { p: 'You can ask for all your money back within 7 days of paying, as long as no certificate has been issued for the course.' },
      { steps: ['Write to us and choose “Payments and refunds”.', 'Give the course name, the date you paid and, if you paid online, the confirmation code.'] },
      { p: 'Online payments go back the way you paid, through Pesapal. How long that takes can differ. The course closes when it is refunded; you can enrol again at any time.' },
    ],
    actions: [{ label: 'Read the terms', do: 'policy-terms' }], related: ['returns', 'leave-course'],
  },
  {
    id: 'safe-payment', topic: 'payments', title: 'Pay safely',
    summary: 'What we never ask for', words: 'scam fraud pin security card details fake message',
    body: [
      { list: ['We never ask for your mobile money PIN, your password or your full card number.', 'Online you pay on the page of Pesapal. Sportech does not see or keep your card number or PIN.', 'Somebody asks you to pay in the name of Sportech and you are not sure? Do not pay. Write to us first at the address in this Help Centre.'] },
    ],
    related: ['charged-not-open', 'report-concern'],
  },

  // ---------- Podcast ----------
  {
    id: 'listen', topic: 'podcast', title: 'Listen to or watch an episode',
    summary: 'You need a free account', words: 'play audio video stream talk show podcast sign in',
    body: [
      { steps: ['Open **Sportech Podcast**.', 'Sign in or create a free account.', 'Choose an episode and press play.'] },
      { p: 'To find something, use the filters for format, category, topic, language and show.' },
      { p: 'Upcoming episodes show a date. They open when they start.' },
    ],
    actions: [{ label: 'Open the Podcast', do: 'podcast' }], related: ['podcast-chat', 'video-problem'],
  },
  {
    id: 'podcast-chat', topic: 'podcast', title: 'Ask a question or write a comment',
    summary: 'In the chat of an episode', words: 'chat comment message live question speaker conversation',
    body: [
      { steps: ['Sign in and open the episode.', 'Choose whether you ask a question or write a comment.', 'Write your message and press **Send**.'] },
      { p: 'Other people can read it. Be kind, and do not write phone numbers, addresses or other private details.' },
      { p: 'A person under 18 can write only if the parent allows it.' },
    ],
    actions: [{ label: 'Open the Podcast', do: 'podcast' }], related: ['listen', 'report-concern', 'my-children'],
  },
  {
    id: 'be-a-guest', topic: 'podcast', title: 'Be a guest or suggest a topic',
    summary: 'Tell us your story or idea', words: 'speaker host pitch idea propose interview sponsor',
    body: [
      { p: 'Write to us and choose “Podcast”. Tell us:' },
      { list: ['who you are and what you do;', 'the topic, and why listeners would care;', 'the language you would speak;', 'how we can reach you.'] },
      { p: 'Do you want to sponsor a show? Write to us in the same way.' },
    ],
    related: ['listen', 'work-with-us'],
  },

  // ---------- Family ----------
  {
    id: 'under-18-join', topic: 'family', title: 'I am under 18. How do I join?',
    summary: 'A parent or guardian agrees first', words: 'child kid young teenager minor age permission parent consent birth date',
    body: [
      { steps: ['Press **Join**, then **Create an account**, and give your real date of birth.', 'Write the email address of your parent or guardian. We send them a message.', 'They read it, use their own account and agree.', 'Sportech phones them to check.', 'After that call they get an email. Now you can create your account.'] },
      { p: 'Tell your parent that a message is coming, and ask them to look in the Spam folder too.' },
      { p: 'Did you choose the wrong date by mistake? You can correct it on the same screen.' },
    ],
    actions: [{ label: 'Join', do: 'sign-up' }], related: ['parent-agree', 'child-limits'],
  },
  {
    id: 'parent-agree', topic: 'family', title: 'I am a parent. How do I give permission?',
    summary: 'From the email to our phone call', words: 'consent guardian approve child request email link expired call',
    body: [
      { steps: ['Open the email “A young person asks for your permission” and press the button in it.', 'Sign in, or create your own account with **the same email address** the message was sent to. You must be 18 or over.', 'Read what we keep about the child, fill in the form and agree.', 'Wait for our call to the number you gave.', 'After the call we email you, and your child can create the account.'] },
      { p: 'If you do not agree, press the button to decline. No account is made and we keep nothing about the request.' },
      { note: 'A request stays open for 7 days. After that, your child must ask again.' },
    ],
    actions: [{ label: 'Sign in', do: 'sign-in' }], related: ['my-children', 'child-limits', 'no-email'],
  },
  {
    id: 'my-children', topic: 'family', title: 'My children: see, change or stop',
    summary: 'Messages, yearly renewal and withdrawing', words: 'parent withdraw consent permission chat renew close child account',
    body: [
      { p: 'Sign in with the account you used to agree. Open **Profile and settings** and look for **My children**. You can:' },
      { list: ['see the account of your child;', 'allow or stop messages in chats;', 'agree for one more year. We remind you by email before the year is over;', 'withdraw your permission.'] },
      { note: 'When you withdraw, the account closes at once. After 30 days we delete everything about the child, certificates too. Until then you can open it again.' },
      { p: 'When your child turns 18, the account becomes their own.' },
    ],
    actions: [{ label: 'Open settings', do: 'settings' }], related: ['child-limits', 'my-data'],
  },
  {
    id: 'child-limits', topic: 'family', title: 'What an account under 18 can and cannot do',
    summary: 'Courses yes, buying no', words: 'child restrictions order pay chat limits kid safe',
    body: [
      { table: { head: ['A young person can', 'A parent must do it'], rows: [
        ['Join free courses', 'Place Shop orders'],
        ['Send a request for a paid course', 'Pay for the course'],
        ['Write messages, if the parent allows it', 'Allow or stop messages'],
      ] } },
    ],
    related: ['under-18-join', 'my-children'],
  },

  // ---------- Problems ----------
  {
    id: 'page-problem', topic: 'problems', title: 'A page is blank, slow or shows an error',
    summary: 'Five things to try', words: 'not loading crash error bug freeze white screen refresh slow broken',
    body: [
      { steps: ['Check your internet connection: does another website open?', 'Load the page again.', 'Close the page and open it again.', 'Update your browser (Chrome, Safari, Edge or Firefox).', 'Try another browser or phone.'] },
      { p: 'Does it still happen? Write to us and say which page it was, what you pressed and what you saw. That helps us to repair it.' },
    ],
    related: ['video-problem', 'sign-in-problem'],
  },
  {
    id: 'video-problem', topic: 'problems', title: 'A video or audio does not play',
    summary: 'No picture, no sound, or it stops', words: 'youtube sound volume buffering playback stream unavailable mute',
    body: [
      { steps: ['Check the volume of your phone and that it is not on silent.', 'Press play again; some phones start only after a second press.', 'Switch between Wi-Fi and mobile data.', 'If you use an ad blocker, turn it off for this website.', 'Try another browser.'] },
      { p: 'Is it only one video? Write to us with its name. Perhaps it was moved or removed.' },
    ],
    related: ['page-problem', 'live-class', 'listen'],
  },
  {
    id: 'no-email', topic: 'problems', title: 'I did not get an email from Sportech',
    summary: 'Look in Spam first', words: 'mail inbox spam junk confirm link verification missing not received',
    body: [
      { steps: ['Wait a few minutes.', 'Look in the **Spam** or **Junk** folder. If it is there, mark it as “not spam”.', 'Search your mailbox for “Sportech”.', 'Check that you wrote your address correctly.', 'Ask for the email again. To confirm your address, use **Send Verification Email** in **Profile and settings**.'] },
      { p: 'Our emails come from sportechinnovationsug@gmail.com. Save this address in your contacts.' },
    ],
    related: ['sign-in-problem', 'emails-and-bell'],
  },

  // ---------- Safety ----------
  {
    id: 'report-concern', topic: 'safety', title: 'Report a safety concern',
    summary: 'Bullying, unwanted contact, a child in danger', words: 'abuse harassment safeguarding bully danger child protection police helpline',
    body: [
      { note: 'Is someone in danger now? In Uganda, call the police on **999** or **112**. For a child you can call the free child helpline Sauti on **116**, day and night.' },
      { p: 'If something on Sportech worries you, for example a message, a person or a class, tell us:' },
      { list: ['what happened and when;', 'where on the website;', 'who was involved, if you know;', 'how we can reach you.'] },
      { p: 'Only our administrators read your message. Are you under 18? Please tell an adult you trust too.' },
    ],
    actions: [{ label: 'Our safeguarding rules', do: 'policy-safeguarding' }], related: ['my-children', 'safe-payment'],
  },
  {
    id: 'my-data', topic: 'safety', title: 'What do you keep about me?',
    summary: 'See, correct or delete your details', words: 'privacy personal data gdpr information birth date delete copy',
    body: [
      { p: 'We keep what we need for your account, courses and orders. The Privacy Policy explains it all.' },
      { list: ['We do not keep the date of birth of an adult, only that you are 18 or over.', 'We do not keep card numbers or mobile money PINs.'] },
      { p: 'You can ask for a copy of your details, or ask us to correct or delete them. Write to us from the email address of your account.' },
    ],
    actions: [{ label: 'Read the Privacy Policy', do: 'policy-privacy' }], related: ['delete-account', 'change-details'],
  },

  // ---------- Work ----------
  {
    id: 'educator-sign-in', topic: 'work', title: 'Sign in as an educator',
    summary: 'With the account an administrator made for you', words: 'teacher coach instructor staff console login username',
    body: [
      { p: 'An administrator makes your educator account and gives you your username.' },
      { steps: ['Press **Sign in** in Sportech Education.', 'Choose the role **Educator** and your academy.', 'Write your username or email address and your password.'] },
      { p: 'You then find your courses, materials, hand-ins and live classes in your console. Is a course missing? Ask your administrator to add you to it.' },
    ],
    actions: [{ label: 'Sign in', do: 'sign-in' }], related: ['work-with-us', 'two-step'],
  },
  {
    id: 'work-with-us', topic: 'work', title: 'Teach, work or partner with us',
    summary: 'Join the team or start a partnership', words: 'job career volunteer partner sponsor school federation apply educator',
    body: [
      { list: ['**Teach or join the team:** open **Join our team** on Sportech Innovations and send the form.', '**Partner with us,** as a school, club, federation or company: write to us and say what you have in mind.'] },
    ],
    actions: [{ label: 'Join our team', do: 'join-team' }], related: ['educator-sign-in', 'be-a-guest'],
  },

  // ---------- Fitness (hidden from visitors until Fitness opens) ----------
  {
    id: 'fitness-start', topic: 'fitness', title: 'Find and start a training programme',
    summary: 'Choose, look inside, start the first day', words: 'fitness workout exercise plan begin gym home',
    body: [
      { steps: [
        'Open **Sportech Fitness** and go to **Training programmes**.',
        'Use the search or the filters: language, level, goal, for whom, and the equipment you have.',
        'Press a programme to see its weeks and days, the equipment, the price and who checked it.',
        'Sign in and answer the health questions once.',
        'Open a training day and press **Start training**.',
      ] },
      { p: 'Every programme was checked and approved before we show it. In a paid programme you can try the first training day for free.' },
    ],
    actions: [{ label: 'See the programmes', do: 'fitness' }], related: ['fitness-health', 'fitness-training', 'fitness-pay'],
  },
  {
    id: 'fitness-health', topic: 'fitness', title: 'The health questions, and training safely',
    summary: 'Seven questions, your answers are not saved', words: 'fitness doctor illness injury pain pregnant heart safe private medical',
    body: [
      { note: 'Do you have strong chest pain, or is it hard to breathe? Stop, and get medical help right away.' },
      { p: 'Before your first training you answer 7 short questions with yes or no. They show whether you should ask a doctor first.' },
      { p: 'If you answer “yes” at least once, please ask a doctor. When the doctor allowed you to train, tick the box and go on.' },
      { p: '**We do not save your answers.** We keep only the date when you finished. We ask again after one year. Has your health changed? Press **Answer again**.' },
      { h: 'While you train' },
      { list: ['Stop when something hurts, or when you feel dizzy or very short of breath.', 'Read the safety tips of each exercise.', 'Are you ill, injured or pregnant? Ask a doctor before you start.'] },
      { p: 'Our trainers and this website cannot replace a doctor.' },
    ],
    related: ['fitness-start', 'fitness-children', 'my-data'],
  },
  {
    id: 'fitness-training', topic: 'fitness', title: 'Do a training: sets, rest, pause and stop',
    summary: 'What the buttons do, continue later', words: 'fitness timer sound skip workout screen continue',
    body: [
      { steps: [
        'Press **Start training**. You see one exercise at a time, with its video, steps and safety tips.',
        'For repetitions: do them, then press **Set done**. For an exercise on time: press **Start**, and the clock counts down.',
        'Between the sets the clock shows your rest. You can press **Start the next set** earlier, or **+15 seconds** to rest longer.',
        'After the last set the day is marked as done.',
      ] },
      { list: ['**Pause** stops the clock. **Skip this exercise** goes to the next one.', 'To leave, press the cross and choose **Stop, and continue later**. Your place is kept on that phone for one day.', 'You can also choose **Finish here and mark the day as done**.', 'You can turn the sound off at the top.'] },
    ],
    related: ['fitness-progress', 'video-problem', 'fitness-health'],
  },
  {
    id: 'fitness-progress', topic: 'fitness', title: 'See my progress',
    summary: 'My fitness: trainings, weeks in a row, history', words: 'fitness history statistics results streak',
    body: [
      { p: 'Open **My fitness**. There you find your next training, the trainings of this week, your weeks in a row, your training time, your programmes and your history.' },
      { p: 'Only you see this page. If you are under 18, your parent or guardian sees how many trainings you finished and when the last one was. For a refund, our team sees how many training days you finished after paying.' },
      { p: 'A training counts when you finish it with at least one set done.' },
    ],
    actions: [{ label: 'Open My fitness', do: 'my-fitness' }], related: ['fitness-tests', 'fitness-training'],
  },
  {
    id: 'fitness-tests', topic: 'fitness', title: 'Fitness tests',
    summary: 'Measure yourself, and again in four weeks', words: 'fitness measure push ups plank sprint jump result score delete',
    body: [
      { steps: ['Open **Fitness tests** and choose a test.', 'Watch the video and read how to do it.', 'Do the test. For some tests you can use the clock on the page.', 'Write your result and press **Save my result**.'] },
      { p: 'Do the same test again in about four weeks to see how you change. The page shows your first, your best and your latest result.' },
      { p: 'Only you see your results. You can delete a result with the bin next to it.' },
    ],
    actions: [{ label: 'See the fitness tests', do: 'fitness-tests' }], related: ['fitness-progress', 'fitness-health'],
  },
  {
    id: 'fitness-pay', topic: 'fitness', title: 'Pay for a programme',
    summary: 'Paid once, no monthly payment', words: 'fitness buy price cost mobile money card pesapal subscription refund money back',
    body: [
      { p: 'Some programmes are free, others have a price. You pay **once** for a programme and keep it. There is no monthly payment.' },
      { p: 'When our trainers improve a programme or take it off the list, you keep the last checked version. You find it in the list and in **My fitness**. Only if something may not be safe do we close it until it is checked again; then you get a message under the bell.' },
      { steps: ['Sign in and open the programme.', 'Try the first training day for free.', 'Press **Pay now online**. You pay by mobile money or card through Pesapal.', 'The other days open as soon as the payment is confirmed.'] },
      { p: 'If the page says that online payment is coming soon, or if you want to pay in another way, press **Write to us** on the programme. We open the programme when we have your payment.' },
      { h: 'Refunds' },
      { p: REFUND_RULE },
      { p: 'You always get the full amount back if you paid twice. After a refund the programme closes.' },
      { p: 'Is something wrong with your payment or your programme? Do you want a refund? Write to us with the name of the programme, the date and the amount. Never send your PIN.' },
    ],
    actions: [{ label: 'Read the terms', do: 'policy-terms' }], related: ['charged-not-open', 'safe-payment', 'fitness-children'],
  },
  {
    id: 'fitness-children', topic: 'fitness', title: 'Fitness for a child under 18',
    summary: 'What the parent does, what the parent sees', words: 'fitness parent guardian young kid permission stop buy',
    body: [
      { p: 'A young person needs an own Sportech account that a parent or guardian agreed to. The parent then answers the health questions:' },
      { steps: ['Sign in with your own account, the one of the parent.', 'Open **Profile and settings**, then **My children**.', 'Press **Fitness health questions** and answer them for the child.'] },
      { list: ['We do not save the answers, only the date. We ask again after one year.', 'You see how many trainings the child finished and when the last one was.', 'To stop, press **Stop Fitness**. The child can then not save new trainings or tests.', 'A child cannot pay. Open the programme with your own account and choose the child under **Who is it for?**'] },
    ],
    related: ['my-children', 'parent-agree', 'fitness-health'],
  },
  {
    id: 'fitness-languages', topic: 'fitness', title: 'Trainings in Luganda, Swahili or English',
    summary: 'Choose the language, English captions', words: 'fitness language luganda swahili kiswahili english captions subtitles video',
    body: [
      { p: 'Our trainers make sessions in English, Luganda or Swahili. Above the programmes and the tests you can choose one language, or **All**.' },
      { p: 'Videos in Luganda and Swahili have English captions. If you do not see them, press the **CC** button in the video.' },
    ],
    related: ['fitness-start', 'video-problem'],
  },
  {
    id: 'fitness-equipment', topic: 'fitness', title: 'Which equipment do I need?',
    summary: 'Often none, and where to buy it', words: 'fitness gear rope ball mat weights shop buy field',
    body: [
      { p: 'Each programme says what you need: no equipment, simple equipment or a sports field. With the filter **I have** you see only programmes that fit.' },
      { p: 'When Sportech Shop sells something you need, you find it on the page of the programme or test. You can of course use your own.' },
    ],
    actions: [{ label: 'See the programmes', do: 'fitness' }], related: ['fitness-start', 'place-order'],
  },
];

/** The first answers in the Help menu of each service. */
export const POPULAR: Record<HelpService, string[]> = {
  innovations: ['what-is-sportech', 'create-account', 'sign-in-problem', 'under-18-join', 'work-with-us'],
  education: ['find-course', 'join-course', 'course-locked', 'hand-in', 'certificate', 'pay-course'],
  podcast: ['listen', 'podcast-chat', 'be-a-guest', 'video-problem', 'sign-in-problem'],
  shop: ['place-order', 'order-status', 'delivery', 'returns', 'change-order'],
  fitness: ['fitness-start', 'fitness-health', 'fitness-training', 'fitness-pay', 'fitness-children'],
};

/** The topic that comes first in the Help Centre, by service. */
export const FIRST_TOPIC: Record<HelpService, HelpTopicId> = {
  innovations: 'account', education: 'learning', podcast: 'podcast', shop: 'shop', fitness: 'fitness',
};

export const findArticle = (id: string | null | undefined) => HELP_ARTICLES.find((a) => a.id === id);
export const findTopic = (id: string | null | undefined) => HELP_TOPICS.find((t) => t.id === id);

/** The general answers that name the services: how they read for people who can open Fitness. */
const WITH_FITNESS: Record<string, Partial<HelpArticle>> = {
  'what-is-sportech': {
    summary: 'Education, Podcast, Shop and Fitness with one account',
    body: [
      { p: 'Sportech Innovations has four services. You use the same email address and password for all of them. You can look around in all of them. The first time you use another service or academy, we ask you to join it. That is free and takes one press.' },
      { list: [
        '**Sportech Education:** courses in four academies: Code, Athlete, Coach and Referees.',
        '**Sportech Podcast:** talks about sport and technology, to watch or listen to.',
        '**Sportech Shop:** sports gear, delivered to you or collected at a pickup point.',
        '**Sportech Fitness:** training programmes with videos, and fitness tests.',
      ] },
      { p: 'You can look around without an account. You need one to join a course, play an episode, place an order or train.' },
    ],
    related: ['create-account', 'join-course', 'place-order', 'fitness-start'],
  },
  'emails-and-bell': {
    summary: 'The bell, and emails about orders, courses and training',
    body: [
      { p: 'The **bell** at the top shows news about your courses, your graded work, your orders and your training programmes.' },
      { p: 'We also email you when your order or course request arrives, when something changes, for example when an order is on its way or a course opens, and when a training programme is paid or refunded.' },
      { p: 'When you write to us through the website, you get a short email that we received your message. If you write more than once on the same day, you get it only the first time.' },
      { p: 'News about a service is sent only if you subscribed at the bottom of its page. To stop it, write to us.' },
    ],
  },
  'my-data': {
    body: [
      { p: 'We keep what we need for your account, courses, orders and training. The Privacy Policy explains it all.' },
      { list: ['We do not keep the date of birth of an adult, only that you are 18 or over.', 'We do not keep card numbers or mobile money PINs.', 'We do not keep your answers to the health questions of Fitness, only the date.'] },
      { p: 'You can ask for a copy of your details, or ask us to correct or delete them. Write to us from the email address of your account.' },
    ],
  },
  'child-limits': {
    body: [
      { table: { head: ['A young person can', 'A parent must do it'], rows: [
        ['Join free courses', 'Place Shop orders'],
        ['Send a request for a paid course', 'Pay for the course'],
        ['Write messages, if the parent allows it', 'Allow or stop messages'],
        ['Train with free programmes and do fitness tests', 'Answer the health questions, and pay for a programme'],
      ] } },
    ],
    related: ['under-18-join', 'my-children', 'fitness-children'],
  },
};
export const readArticle = (a: HelpArticle, showFitness: boolean): HelpArticle => (showFitness ? { ...a, ...WITH_FITNESS[a.id] } : a);

/** Until Fitness opens (piece F17), only people who may open Fitness read about it here. */
export const mayRead = (topic: HelpTopicId, showFitness: boolean) => showFitness || topic !== 'fitness';
