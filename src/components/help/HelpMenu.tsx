import React from 'react';
import { ChevronRight, LifeBuoy, Mail, MessageCircleQuestion, Search } from 'lucide-react';
import { POPULAR, findArticle, type HelpService } from '../../help/helpContent';
import { openHelp } from '../../help/openHelp';
import {
  topBarMenuHeader, topBarMenuHeading, topBarMenuHint, topBarMenuIcon, topBarMenuItem, topBarMenuLink,
  topBarMenuPanel, topBarMenuSection, topBarMenuSub, topBarMenuTitle,
} from '../common/topBarStyles';

const SUBTITLES: Record<HelpService, string> = {
  innovations: 'Your account and our services',
  education: 'Courses, hand-ins and certificates',
  podcast: 'Listening and taking part',
  shop: 'Orders, delivery and returns',
  fitness: 'Programmes, training and tests',
};

/** The links of the Help button. The same in all services; the first answers fit the service. */
export const HelpMenuLinks: React.FC<{ service: HelpService; onClose: () => void }> = ({ service, onClose }) => {
  const go = (page: string) => () => {
    onClose();
    openHelp(page, service);
  };
  return (
    <div className="space-y-0.5 pt-1">
      <button type="button" onClick={go('home')} className={topBarMenuItem}>
        <span className={topBarMenuIcon}><Search className="h-[18px] w-[18px]" aria-hidden="true" /></span>
        <span className="min-w-0">
          <span className={`block ${topBarMenuTitle}`}>Help Centre</span>
          <span className={`block ${topBarMenuHint}`}>Search all answers</span>
        </span>
      </button>
      <div className={topBarMenuSection}>
        {POPULAR[service].map((id) => (
          <button key={id} type="button" onClick={go(id)} className={topBarMenuLink}>
            <span className="min-w-0 flex-1">{findArticle(id)?.title}</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#245BFF]" aria-hidden="true" />
          </button>
        ))}
      </div>
      <div className={topBarMenuSection}>
        <button type="button" onClick={go(`faq-${service === 'innovations' ? 'general' : service}`)} className={topBarMenuLink}>
          <MessageCircleQuestion className="h-4 w-4 shrink-0 text-[#245BFF]" aria-hidden="true" /><span>Frequently asked questions</span>
        </button>
        <button type="button" onClick={go('topic-problems')} className={topBarMenuLink}>
          <LifeBuoy className="h-4 w-4 shrink-0 text-[#245BFF]" aria-hidden="true" /><span>Something does not work</span>
        </button>
        <button type="button" onClick={go('contact')} className={topBarMenuLink}>
          <Mail className="h-4 w-4 shrink-0 text-[#245BFF]" aria-hidden="true" /><span>Contact us</span>
        </button>
      </div>
    </div>
  );
};

/** The panel under the Help button of the top bar. */
export const HelpMenuPanel: React.FC<{ service: HelpService; onClose: () => void }> = (props) => (
  <div className={topBarMenuPanel('20rem')}>
    <div className={topBarMenuHeader}>
      <p className={topBarMenuHeading}>Help</p>
      <p className={topBarMenuSub}>{SUBTITLES[props.service]}</p>
    </div>
    <HelpMenuLinks {...props} />
  </div>
);
