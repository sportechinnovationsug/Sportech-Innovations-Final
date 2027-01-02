import { REFUND_RULE } from '../services/fitness/refundRule';
import { mayRead, type HelpService, type HelpTopicId } from './helpContent';

/**
 * Frequently asked questions (task 10.7a): one short answer each, by app and for the whole platform.
 * `more` names the full answer in helpContent.ts. The same rule holds here: say only what is true today,
 * and promise nothing the owner has not decided (delivery times, recognition by others, discounts).
 */
export type FaqGroupId = 'general' | HelpService;
export interface Faq { id: string; question: string; answer: string; more?: string }
export interface FaqGroup { id: FaqGroupId; title: string; topic: HelpTopicId; faqs: Faq[] }

const list = (group: FaqGroupId, rows: [string, string, string?][]): Faq[] =>
  rows.map(([question, answer, more], i) => ({ id: `${group}-${i + 1}`, question, answer, more }));

export const FAQ_GROUPS: FaqGroup[] = [
  {
    id: 'general', title: 'Whole platform', topic: 'account',
    faqs: list('general', [
      ['What is Sportech?', 'Sportech Innovations brings sport and technology together. It has three services: Education (courses), Podcast (talks) and Shop (sports gear).', 'what-is-sportech'],
      ['Does an account cost anything?', 'No. An account is free. You pay only for paid courses and for what you order in the Shop.', 'create-account'],
      ['Do I need a new account for each service?', 'No. You use one email address and password everywhere. The first time you use another service or academy, we ask you to join it. That is free and takes one press.', 'create-account'],
      ['Can I look around without an account?', 'Yes. You need an account to join a course, play an episode or place an order.', 'what-is-sportech'],
      ['Do I have to install an app?', 'No. Sportech works in the browser of your phone, tablet or computer.'],
      ['Can people under 18 join?', 'Yes, after a parent or guardian agrees and Sportech has phoned them.', 'under-18-join'],
      ['Why do you ask for my date of birth?', 'To know if a parent must agree first. We do not keep the date of birth of an adult.', 'my-data'],
      ['I did not get the email to confirm my address. What now?', 'Look in your Spam folder first. You can also ask for the email again.', 'no-email'],
      ['I forgot my password. What can I do?', 'Press “Forgot password?” when you sign in. We email you a link to choose a new one.', 'reset-password'],
      ['Is my information safe?', 'Your account is protected by your password, and you can add a code from your phone (2FA). We do not keep card numbers or mobile money PINs. The Privacy Policy explains what we keep.', 'my-data'],
      ['How do I delete my account?', 'In Profile and settings, under Security & 2FA. This cannot be undone.', 'delete-account'],
      ['How do I reach a person at Sportech?', 'Press “Contact us” in this Help Centre. Our team answers by email. To answer us, press “Write back” in that email.'],
    ]),
  },
  {
    id: 'education', title: 'Education', topic: 'learning',
    faqs: list('education', [
      ['Which academies are there?', 'Four: Code, Athlete, Coach and Referees. You can learn in more than one.', 'what-is-sportech'],
      ['Are there free courses?', 'A course can be free or paid. The price is on the course page. Everybody can see what a free course is about; it opens as soon as you enrol.', 'join-course'],
      ['Can I try a paid course first?', 'New learners can study chosen paid courses free for 7 days. Look for the button “Start free trial”.', 'free-trial'],
      ['Am I charged when the free 7 days are over?', 'No. Nothing is charged by itself. To go on, you pay for the course.', 'free-trial'],
      ['Can I pay for only a part of a course?', 'Yes. Choose “Pay per module” on a paid course. You start with the first module, with all its sub-modules, and add the next one when you are ready.', 'pay-course'],
      ['Why can I not see all the modules of a paid course?', 'You see what is inside a paid course after you are enrolled. If you pay module by module, you see the modules you have and the next one.', 'join-course'],
      ['How do I pay for a course?', 'Press “Pay another way” to send a request; our team agrees the payment with you. When online payment is open, you can also pay with mobile money or a card.', 'pay-course'],
      ['Why can I not enrol in a course that says “Coming soon”?', 'Its lessons are not ready yet. You can look at it now, and enrol as soon as the lessons are there.', 'join-course'],
      ['I paid. When does my course open?', 'As soon as the payment is confirmed. You get an email.', 'course-locked'],
      ['Can I learn at my own speed?', 'Yes. You go through the modules in your own time. Live classes and some tasks have a date, which you see beside them.', 'study-unit'],
      ['Why is the next sub-module locked?', 'Sub-modules open in order. Finish the one before it and press “Complete sub-module”. You can open any other module you have at any time.', 'course-locked'],
      ['My file is too big to hand in. What can I do?', 'A file can be up to 750 KB. Put a larger file in Google Drive or OneDrive and use “Share Link”.', 'hand-in'],
      ['Do I get a certificate?', 'Yes, when you have finished every module and the course is free or paid.', 'certificate'],
      ['Will my school or employer accept the certificate?', 'It shows that you finished a Sportech course, and anyone can check that it is real. Whether it counts for a job or a school is their decision, so please ask them.', 'verify-certificate'],
      ['Can I get my money back?', 'Yes, if you ask within 7 days of paying and no certificate has been issued.', 'refund-course'],
    ]),
  },
  {
    id: 'podcast', title: 'Podcast', topic: 'podcast',
    faqs: list('podcast', [
      ['Does the podcast cost anything?', 'No. You need only a free account to play the episodes.', 'listen'],
      ['What are the episodes about?', 'Sport, technology, and how the two work together.', 'listen'],
      ['In which languages are the episodes?', 'An episode can be in English, Luganda or Swahili. Use the language filter to see what there is now.', 'listen'],
      ['Can I listen without video?', 'Yes. Choose the audio episodes with the format filter. You can also play audio faster.', 'listen'],
      ['How do I join a live episode?', 'Sign in and open it when it starts. Until then it is shown with its date.', 'listen'],
      ['Can I ask the speaker a question?', 'Yes. Sign in, open the episode and write in its chat. Other people can read it.', 'podcast-chat'],
      ['Can I be a guest or suggest a topic?', 'Yes, we would like to hear from you. Write to us about yourself and your topic.', 'be-a-guest'],
      ['Why does an episode not play?', 'Often it is the internet connection, an ad blocker or the sound setting of the phone.', 'video-problem'],
    ]),
  },
  {
    id: 'shop', title: 'Shop', topic: 'shop',
    faqs: list('shop', [
      ['How do I order?', 'Put the product in your bag, go to the checkout, choose delivery or pickup, and place the order.', 'place-order'],
      ['When and how do I pay?', 'When you get your order, by cash or mobile money. When online payment is open, you can also pay after ordering.', 'pay-order'],
      ['What does delivery cost?', 'It depends on your district. The checkout shows the fee before you order. Collecting at a pickup point is free.', 'delivery'],
      ['Do you deliver outside Uganda?', 'You can order for the districts in Uganda that the checkout shows. For another country, write to us before you order.', 'delivery'],
      ['How long does delivery take?', 'That depends on the product and your district. We email you when your order is on its way. Do you need it by a certain day? Ask us before you order.', 'delivery'],
      ['Where is my order?', 'Open “My orders”. There you see the status of each order.', 'order-status'],
      ['Can I cancel my order?', 'Yes, in “My orders”, while the status is Pending. If you already paid, you get all your money back.', 'change-order'],
      ['The size does not fit. Can I return it?', 'No. We do not take products back because of a wrong size, so please check the size before you order.', 'returns'],
      ['My product is faulty, wrong or broken. What now?', 'Tell us within 7 days of receiving it. We exchange it and pay the transport. If we cannot exchange it, you get your money back.', 'returns'],
      ['A product is sold out. Will it come back?', 'We cannot promise it. Write to us which product and size you want, or subscribe to the Shop news at the bottom of the Shop.'],
      ['Can my team, school or club order many pieces?', 'Yes. Write to us with the products, sizes, numbers and the date before you order.', 'team-order'],
      ['Why can a person under 18 not order?', 'A child’s account cannot order or pay. A parent can order with their own account.', 'child-limits'],
    ]),
  },
  {
    id: 'fitness', title: 'Fitness', topic: 'fitness',
    faqs: list('fitness', [
      ['Do I need an account to train?', 'You can look at the programmes without an account. To train, to do tests and to see your progress you need one. It is free.', 'fitness-start'],
      ['Are the training programmes free?', 'Some are free, others have a price. The price is on the programme. You pay once and keep it.', 'fitness-pay'],
      ['Can I try a paid programme before I pay?', 'Yes. The first training day is free with your account.', 'fitness-pay'],
      ['Can I get my money back for a programme?', REFUND_RULE, 'fitness-pay'],
      ['Do I need a gym or equipment for the programmes?', 'Not always. Use the filter “I have” to find programmes without any equipment.', 'fitness-equipment'],
      ['Do you save my answers to the health questions?', 'No. We keep only the date when you finished them.', 'fitness-health'],
      ['I am ill, injured or pregnant. Can I train?', 'Please ask a doctor first, and show the doctor the programme you want to do.', 'fitness-health'],
      ['Who sees my trainings and test results?', 'Only you. If you are under 18, your parent or guardian sees how many trainings you finished and when the last one was, but not your test results. For a refund, our team sees how many training days you finished after paying.', 'fitness-progress'],
      ['I had to stop in the middle of a training. What now?', 'Open the same day again on the same phone within one day and press “Continue training”.', 'fitness-training'],
      ['Are there trainings in Luganda or Swahili?', 'Our trainers can make sessions in English, Luganda and Swahili. Choose the language above the list to see what there is now.', 'fitness-languages'],
      ['Who checks the training programmes?', 'A checker chosen by Sportech looks at the videos, steps and safety tips before a programme is shown. The name of the checker is on the programme.', 'fitness-start'],
    ]),
  },
  {
    id: 'innovations', title: 'Innovations', topic: 'work',
    faqs: list('innovations', [
      ['What is the difference between Sportech Innovations and the three services?', 'Sportech Innovations is the parent company. Its pages tell you about the company, the news and the team. Education, Podcast and Shop are its services.', 'what-is-sportech'],
      ['How can I work with Sportech?', 'Open “Join our team” and choose a role, or send a general application.', 'work-with-us'],
      ['Can I teach at Sportech?', 'Send an application through “Join our team”. If we agree, an administrator makes your educator account.', 'work-with-us'],
      ['Can my school, club or company become a partner?', 'Yes, we are open to it. Write to us and say what you have in mind.', 'work-with-us'],
      ['Can I sponsor a course, an episode or an event?', 'Write to us and tell us what you would like to support.', 'work-with-us'],
      ['Where do I find news about Sportech?', 'On the News page of Sportech Innovations and on our social media pages, which are linked at the bottom of the website.'],
    ]),
  },
];

/** Short answers that name the services: how they read for people who can open Fitness. */
const WITH_FITNESS: Record<string, Pick<Faq, 'answer'> & Partial<Faq>> = {
  'What is Sportech?': { answer: 'Sportech Innovations brings sport and technology together. It has four services: Education (courses), Podcast (talks), Shop (sports gear) and Fitness (training programmes).' },
  'Does an account cost anything?': { answer: 'No. An account is free. You pay only for paid courses, paid training programmes and what you order in the Shop.' },
  'Can I look around without an account?': { answer: 'Yes. You need an account to join a course, play an episode, place an order or train.' },
  'What is the difference between Sportech Innovations and the three services?': {
    question: 'What is the difference between Sportech Innovations and the four services?',
    answer: 'Sportech Innovations is the parent company. Its pages tell you about the company, the news and the team. Education, Podcast, Shop and Fitness are its services.',
  },
};
export const faqGroups = (showFitness: boolean): FaqGroup[] =>
  showFitness ? FAQ_GROUPS.map((g) => ({ ...g, faqs: g.faqs.map((f) => ({ ...f, ...WITH_FITNESS[f.question] })) })) : FAQ_GROUPS.filter((g) => mayRead(g.topic, false));
export const ALL_FAQS: Faq[] = FAQ_GROUPS.flatMap((g) => g.faqs);
export const findFaqGroup = (id: string | null | undefined) => FAQ_GROUPS.find((g) => g.id === id);
