while True:
    if distance() < 80:
        forward(100)
    elif distance_left() < 80:
        left(70)
    elif distance_right() < 80:
        right(70)
    else:
        right(60)
