<?php
# Decoy. Not in public/: after a "mirror --delete" it must be gone from the
# container. Still there, and --delete did not do its job — in production, the
# previous site's files would stay in place.
