import { forOwner } from '../../server/api';
import { checkPicture } from '../../server/picture';
import { addPhotos, Refused } from '../../server/posts';
import {
  isPublishable,
  PICTURE_BYTES_MAX,
  PICTURES_MAX,
} from '../../write/post';

export const prerender = false;

/** 新しい写真を受け取る。fields（JSON）と picture（画像）を、写真の数だけ、同じ順で送ってもらう */
export const POST = forOwner(async ({ request }) => {
  const form = await request.formData().catch(() => undefined);
  const texts = form?.getAll('fields') ?? [];
  const files = form?.getAll('picture') ?? [];
  if (!texts.length || texts.length > PICTURES_MAX)
    throw new Refused('invalid');
  if (texts.length !== files.length) throw new Refused('invalid');
  return addPhotos(
    await Promise.all(
      texts.map(async (text, index) => ({
        fields: readFields(text),
        picture: await readPicture(files[index]),
      })),
    ),
  );
});

function readFields(text: FormDataEntryValue) {
  let fields: unknown;
  try {
    fields = JSON.parse(String(text));
  } catch {
    throw new Refused('invalid');
  }
  if (!isPublishable('photo', fields)) throw new Refused('invalid');
  return fields;
}

async function readPicture(file: FormDataEntryValue) {
  if (typeof file === 'string' || file.size > PICTURE_BYTES_MAX) {
    throw new Refused('bad-picture');
  }
  const picture = checkPicture(new Uint8Array(await file.arrayBuffer()));
  if (!picture) throw new Refused('bad-picture');
  return picture;
}
