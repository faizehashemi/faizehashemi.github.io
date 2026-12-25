-- Room key cards (Madina): the cards really given to a room, when a desk wrote another number than its beds (children often get none). NULL = one card per bed.
ALTER TABLE key_cards ADD COLUMN given INTEGER;
