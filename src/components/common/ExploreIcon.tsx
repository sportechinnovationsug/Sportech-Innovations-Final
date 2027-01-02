import React from 'react';
import { Compass, Menu } from 'lucide-react';

/** Icon of the Explore button in the top bar: three lines on phones and tablets, the compass on computers. */
export const ExploreIcon: React.FC = () => (
  <>
    <Menu className="w-[22px] h-[22px] shrink-0 xl:hidden" strokeWidth={2.25} aria-hidden="true" />
    <Compass className="hidden w-[18px] h-[18px] shrink-0 xl:block" aria-hidden="true" />
  </>
);
