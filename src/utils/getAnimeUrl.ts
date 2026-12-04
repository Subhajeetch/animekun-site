const getAnimeId = (title: string, id: number): string => {
  const sanitizedTitle = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

  return sanitizedTitle ? `${sanitizedTitle}-${id}` : String(id);
};

export default getAnimeId;
