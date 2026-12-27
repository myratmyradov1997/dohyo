while True:
    if distance() < 80:
        forward(100)
    elif distance_left() < 80:
        left(100)
    elif distance_right() < 80:
        right(100)
    else:
        right(100)
