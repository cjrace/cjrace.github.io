import type { ImageMetadata } from 'astro';
import headshot from './assets/cam-headshot.png';
import cover from './assets/filey-brigg-cover.png';
import climbing from './assets/cam-climbing.jpg';

type Photograph = { src: ImageMetadata; alt: string; width: number; height: number };

export const site = {
  name: 'Cam Race',
  description:
    'Statistics, software and trying to do some good. Projects, writing and talks by Cam Race.',
  profiles: {
    github: 'https://github.com/cjrace',
    almostYellow: 'https://www.almostyellow.co.uk/',
    linkedIn: 'https://www.linkedin.com/in/cam-race-a5048b106/' as string | undefined,
  },
  photograph: {
    src: headshot,
    alt: 'Cam Race',
    width: 160,
    height: 160,
  } as Photograph | undefined,
  outdoors: {
    src: climbing,
    alt: 'Cam wearing a climbing helmet and sunglasses, with a rope over their shoulders, standing on a rock above green Yorkshire fields',
    width: 460,
    height: 460,
  },
  cover: {
    src: cover,
    alt: 'Sunrise over Filey Brigg on the Yorkshire coast',
    originalPhotographer: 'TimHill',
    originalSource: 'https://pixabay.com/photos/filey-brigg-filey-focus-sunrise-2710804/',
  },
};

export const profiles = [
  { label: 'GitHub', url: site.profiles.github },
  ...(site.profiles.linkedIn ? [{ label: 'LinkedIn', url: site.profiles.linkedIn }] : []),
];
