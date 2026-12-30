import { DeleteDateColumn } from 'typeorm';

import { recordInferredColumn } from '../column-types.ts';
import { type BaseEntity, createSystemEntityTrait } from '../entity.ts';

export const WithSoftDelete = createSystemEntityTrait((BaseClass) => {
  class SoftDeleteTrait extends BaseClass {
    @DeleteDateColumn()
    deletedAt!: Date;

    delete<T extends BaseEntity>(this: T) {
      return this.softRemove();
    }
  }

  recordInferredColumn(SoftDeleteTrait, 'deletedAt', { kind: 'date' });

  return SoftDeleteTrait;
});
