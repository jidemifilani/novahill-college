/**
 * Website photos with their images, for next/image. Static imports let
 * Next.js know each size (no layout shift) and make a blurred placeholder.
 * Credits and alt text live in photo-credits.ts.
 */
import type { StaticImageData } from 'next/image';

import sportsSenior100mImage from '@/assets/photos/sports-senior-100m.jpg';
import sportsJuniorGirls100mImage from '@/assets/photos/sports-junior-girls-100m.jpg';
import sportsRelayImage from '@/assets/photos/sports-relay.jpg';
import sportsTugOfWarImage from '@/assets/photos/sports-tug-of-war.jpg';
import sportsTugOfWarRopeImage from '@/assets/photos/sports-tug-of-war-rope.jpg';
import sportsMarchPastImage from '@/assets/photos/sports-march-past.jpg';
import sportsTrackImage from '@/assets/photos/sports-track.jpg';
import sportsDistanceRaceImage from '@/assets/photos/sports-distance-race.jpg';
import prizeTrophiesImage from '@/assets/photos/prize-trophies.jpg';
import cultureDanceTroupeImage from '@/assets/photos/culture-dance-troupe.jpg';
import cultureDancersImage from '@/assets/photos/culture-dancers.jpg';
import assemblyImage from '@/assets/photos/assembly.jpg';
import classPhysicsImage from '@/assets/photos/class-physics.jpg';
import classWhiteboardImage from '@/assets/photos/class-whiteboard.jpg';
import classMapOfNigeriaImage from '@/assets/photos/class-map-of-nigeria.jpg';
import ictLibraryComputersImage from '@/assets/photos/ict-library-computers.jpg';
import ictLaptopsImage from '@/assets/photos/ict-laptops.jpg';
import classSeatedImage from '@/assets/photos/class-seated.jpg';
import classroomEmptyImage from '@/assets/photos/classroom-empty.jpg';
import examHallImage from '@/assets/photos/exam-hall.jpg';
import labScienceImage from '@/assets/photos/lab-science.jpg';
import labPracticalImage from '@/assets/photos/lab-practical.jpg';
import libraryStacksImage from '@/assets/photos/library-stacks.jpg';
import libraryStudyRoomImage from '@/assets/photos/library-study-room.jpg';
import campusFieldImage from '@/assets/photos/campus-field.jpg';
import campusBuildingsImage from '@/assets/photos/campus-buildings.jpg';
import schoolHallImage from '@/assets/photos/school-hall.jpg';
import roboticsRoverImage from '@/assets/photos/robotics-rover.jpg';
import debateSessionImage from '@/assets/photos/debate-session.jpg';
import examWritingImage from '@/assets/photos/exam-writing.jpg';

import { PHOTO_CREDITS, type PhotoCredit, type PhotoKey } from './photo-credits';

export { creditLine, PHOTO_CREDITS, type PhotoCredit, type PhotoKey } from './photo-credits';

const IMAGES: Record<PhotoKey, StaticImageData> = {
  'sports-senior-100m': sportsSenior100mImage,
  'sports-junior-girls-100m': sportsJuniorGirls100mImage,
  'sports-relay': sportsRelayImage,
  'sports-tug-of-war': sportsTugOfWarImage,
  'sports-tug-of-war-rope': sportsTugOfWarRopeImage,
  'sports-march-past': sportsMarchPastImage,
  'sports-track': sportsTrackImage,
  'sports-distance-race': sportsDistanceRaceImage,
  'prize-trophies': prizeTrophiesImage,
  'culture-dance-troupe': cultureDanceTroupeImage,
  'culture-dancers': cultureDancersImage,
  assembly: assemblyImage,
  'class-physics': classPhysicsImage,
  'class-whiteboard': classWhiteboardImage,
  'class-map-of-nigeria': classMapOfNigeriaImage,
  'ict-library-computers': ictLibraryComputersImage,
  'ict-laptops': ictLaptopsImage,
  'class-seated': classSeatedImage,
  'classroom-empty': classroomEmptyImage,
  'exam-hall': examHallImage,
  'lab-science': labScienceImage,
  'lab-practical': labPracticalImage,
  'library-stacks': libraryStacksImage,
  'library-study-room': libraryStudyRoomImage,
  'campus-field': campusFieldImage,
  'campus-buildings': campusBuildingsImage,
  'school-hall': schoolHallImage,
  'robotics-rover': roboticsRoverImage,
  'debate-session': debateSessionImage,
  'exam-writing': examWritingImage,
};

export type SitePhoto = { image: StaticImageData; alt: string; credit: PhotoCredit };

export const photo = (key: PhotoKey): SitePhoto => ({
  image: IMAGES[key],
  alt: PHOTO_CREDITS[key].alt,
  credit: PHOTO_CREDITS[key],
});

export const PHOTO_KEYS = Object.keys(PHOTO_CREDITS) as PhotoKey[];
