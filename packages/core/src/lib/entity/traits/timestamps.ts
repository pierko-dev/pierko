import { Field } from 'type-graphql';
import { CreateDateColumn, UpdateDateColumn } from 'typeorm';

import { recordInferredColumn } from '../column-types.ts';
import { createSystemEntityTrait } from '../entity.ts';

export const WithTimestamps = createSystemEntityTrait((BaseClass) => {
  class TimestampsTrait extends BaseClass {
    @Field(() => Date, { nullable: true })
    @CreateDateColumn()
    createdAt!: Date;

    @Field(() => Date, { nullable: true })
    @UpdateDateColumn()
    updatedAt!: Date;
  }

  recordInferredColumn(TimestampsTrait, 'createdAt', { kind: 'date' });
  recordInferredColumn(TimestampsTrait, 'updatedAt', { kind: 'date' });

  return TimestampsTrait;
});
