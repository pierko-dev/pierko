import { Field, Int } from 'type-graphql';
import { VersionColumn } from 'typeorm';

import { createEntityTrait } from '../entity.ts';

export const WithVersion = createEntityTrait((BaseClass) => {
  class VersionTrait extends BaseClass {
    @Field(() => Int)
    @VersionColumn()
    version!: number;
  }

  return VersionTrait;
});
