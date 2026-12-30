import { Field, Int } from 'type-graphql';
import { VersionColumn } from 'typeorm';

import { createSystemEntityTrait } from '../entity.ts';

export const WithVersion = createSystemEntityTrait((BaseClass) => {
  class VersionTrait extends BaseClass {
    @Field(() => Int)
    @VersionColumn()
    version!: number;
  }

  return VersionTrait;
});
