import type { ComponentType } from 'react';
import type { SectionProps } from './shared';
import { NothingSection as Nothing } from './Placeholder';
import {
  CelebrantSection,
  CustomImageSection,
  CustomTextSection,
  FooterSection,
  HashtagSection,
  HeroSection,
  MessageSection,
  QuoteSection,
  WelcomeSection,
} from './Text';
import {
  AddToCalendarSection,
  CountdownSection,
  DressCodeSection,
  EventDetailsSection,
  MapSection,
  PlaceSection,
  ProgramSection,
  VenueSection,
} from './Event';
import { CustomVideoSection, GallerySection, VideoSection } from './Media';
import { RsvpSection } from './Rsvp';
import { QrCodeSection, WishesSection } from './Share';
import {
  ContactSection,
  FaqSection,
  GiftRegistrySection,
  GroupsSection,
  InfoCardsSection,
  LivestreamSection,
  MenuSection,
  MonetaryGiftSection,
  RemindersSection,
  SocialSection,
  TimelineSection,
} from './Lists';

export const SECTION_COMPONENTS: Record<string, ComponentType<SectionProps>> = {
  cover: Nothing, // rendered as the opening screen
  music: Nothing, // drives the floating player
  hero: HeroSection,
  welcome: WelcomeSection,
  celebrant: CelebrantSection,
  event_details: EventDetailsSection,
  countdown: CountdownSection,
  venue: VenueSection,
  map: MapSection,
  program: ProgramSection,
  dress_code: DressCodeSection,
  gallery: GallerySection,
  add_to_calendar: AddToCalendarSection,
  faq: FaqSection,
  contact: ContactSection,
  footer: FooterSection,
  love_story: TimelineSection,
  story: TimelineSection,
  timeline: TimelineSection,
  entourage: GroupsSection,
  sponsors: GroupsSection,
  parents: MessageSection,
  thank_you: MessageSection,
  ceremony: PlaceSection,
  reception: PlaceSection,
  gift_registry: GiftRegistrySection,
  monetary_gift: MonetaryGiftSection,
  video: VideoSection,
  custom_video: CustomVideoSection,
  livestream: LivestreamSection,
  accommodation: InfoCardsSection,
  transportation: InfoCardsSection,
  menu: MenuSection,
  hashtag: HashtagSection,
  social_feed: SocialSection,
  quote: QuoteSection,
  scripture: QuoteSection,
  reminders: RemindersSection,
  custom_text: CustomTextSection,
  custom_image: CustomImageSection,
  rsvp: RsvpSection,
  wishes: WishesSection,
  qr_code: QrCodeSection,
};
