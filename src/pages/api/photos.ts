import { forOwner, parse, readPictures } from '../../server/api';
import { addPhotos, Refused } from '../../server/posts';
import { isPublishable, PICTURES_MAX } from '../../write/post';

export const prerender = false;

/** 新しい写真を受け取る。fields（JSON）と picture（画像）を、写真の数だけ、同じ順で送ってもらう */
export const POST = forOwner(async ({ request }) => {
  const form = await request.formData().catch(() => undefined);
  const texts = form?.getAll('fields') ?? [];
  if (!form || !texts.length || texts.length > PICTURES_MAX) {
    throw new Refused('invalid');
  }
  if (texts.length !== form.getAll('picture').length) {
    throw new Refused('invalid');
  }
  const set = texts.map(readFields);
  const pictures = await readPictures(form);
  return addPhotos(
    set.map((fields, index) => ({ fields, picture: pictures[index] })),
  );
});

function readFields(text: FormDataEntryValue) {
  const fields: unknown = parse(text);
  if (!isPublishable('photo', fields)) throw new Refused('invalid');
  return fields;
}
